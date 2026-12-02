// ─── App ───────────────────────────────────────────────────────────
// Root component for the phone controller client.
// Gates on player name entry, then connects to the TV host via
// CouchKit's useGameClient hook. Routes screens based on connection
// status and game state.

import type React from "react";
import { useMemo, useState } from "react";
import {
  useGameClient,
  createRelayTransport,
  useRelayRoom,
  describeRelayError,
  normalizeRoomCode,
} from "@couch-kit/client";
import { EMPTY_CLIENT_VIEW, type HostAction, type HostClientView } from "@card-engine/shared";
import { NameEntryScreen } from "./screens/NameEntryScreen.js";
import { JoinScreen } from "./screens/JoinScreen.js";
import { ConnectingScreen } from "./screens/ConnectingScreen.js";
import { WaitingScreen } from "./screens/WaitingScreen.js";
import { CatalogScreen } from "./screens/CatalogScreen.js";
import { LobbyScreen } from "./screens/LobbyScreen.js";
import { PlayingScreen } from "./screens/PlayingScreen.js";
import { ResultScreen } from "./screens/ResultScreen.js";
import { Toast } from "./components/Toast.js";
import { ConnectionIndicator } from "./components/ConnectionIndicator.js";
import { ScreenTransition } from "./components/ScreenTransition.js";

const STORAGE_KEY = "ck_player_name";

// The relay that carries the room (`?room=CODE`) between the phones and the
// browser display. Fixed at build time on purpose: a `?relay=` link would let
// anyone who can show a player a QR code point their phone at another relay.
const RELAY_URL = import.meta.env.VITE_RELAY_URL ?? "wss://couch-kit-relay.faluciano.workers.dev";

function readStoredName(): string | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored?.trim() ? stored.trim() : null;
  } catch {
    return null;
  }
}

// ─── App (Name Gate) ───────────────────────────────────────────────

export function App(): React.JSX.Element {
  const { roomId, setRoomId } = useRelayRoom();

  // The room comes first: it is the connection prerequisite, and the client
  // must not mount without one — with no relay transport `useGameClient` falls
  // back to a LAN socket that cannot exist on a hosted controller, and those
  // retries would drown out anything this screen reports. Scanning the QR fills
  // the code in, so that path is unchanged.
  if (!roomId) return <JoinScreen onJoin={setRoomId} />;

  return <NameGate key={roomId} roomId={roomId} onRejoin={setRoomId} />;
}

// ─── Name Gate ─────────────────────────────────────────────────────

function NameGate({
  roomId,
  onRejoin,
}: {
  readonly roomId: string;
  readonly onRejoin: (code: string) => void;
}): React.JSX.Element {
  const [playerName, setPlayerName] = useState<string | null>(readStoredName);

  if (!playerName) {
    return (
      <NameEntryScreen
        onConfirm={(name) => {
          try {
            localStorage.setItem(STORAGE_KEY, name);
          } catch {
            // localStorage may be unavailable
          }
          setPlayerName(name);
        }}
      />
    );
  }

  return (
    <GameClient
      roomId={roomId}
      onRejoin={onRejoin}
      playerName={playerName}
      onChangeName={() => {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {
          // localStorage may be unavailable
        }
        setPlayerName(null);
      }}
    />
  );
}

// ─── Game Client ───────────────────────────────────────────────────

interface GameClientProps {
  readonly roomId: string;
  readonly onRejoin: (code: string) => void;
  readonly playerName: string;
  readonly onChangeName: () => void;
}

function GameClient({
  roomId,
  onRejoin,
  playerName,
  onChangeName,
}: GameClientProps): React.JSX.Element {
  // No reducer: the host projects state per player, so this client holds a
  // view rather than the whole game and cannot reduce over it. It renders what
  // the host sends — which is the point, since the cards it must not see are
  // never delivered.
  const { status, state, playerId, sendAction, sendActionWithResult, disconnectReason, reconnect } =
    useGameClient<HostClientView, HostAction>({
      initialState: EMPTY_CLIENT_VIEW,
      name: playerName,
      createTransport: createRelayTransport({
        url: RELAY_URL,
        roomId,
        // The relay dropped one frame (too large, malformed) but kept the
        // session. A move it carried times out as failed and shows a toast.
        onRelayError: (code, message) => console.warn(`[relay] ${code}: ${message}`),
      }),
      // A new code connects to the new room at once, with a fresh retry budget.
      connectionKey: roomId,
    });

  // After a final relay error (wrong or expired code, a busy server) the
  // player may enter the same code again — say, once the display is up.
  // Setting an unchanged code changes nothing, so retry it explicitly.
  const handleJoin = (code: string): void => {
    if (normalizeRoomCode(code) === roomId) reconnect();
    else onRejoin(code);
  };

  // A terminal relay failure (wrong or expired code, full room) is worth
  // explaining; an ordinary drop is retried and needs no screen.
  const joinError = describeRelayError(disconnectReason);

  // The host computed these from state this client no longer receives.
  const { playerView, validActions } = state;
  const playableCardIds = useMemo(
    (): ReadonlySet<string> => new Set(state.playableCardIds),
    [state.playableCardIds],
  );

  // ── Guards (after all hooks) ──
  // A room-level failure is terminal, so show what went wrong and let the
  // player retype the code — ConnectingScreen would spin forever.
  if (joinError) {
    return <JoinScreen onJoin={handleJoin} error={joinError} />;
  }

  if (status !== "connected" || !playerId) {
    return <ConnectingScreen status={status} />;
  }

  // ── Derive error state for Toast ──
  const actionError = state.actionError;
  const isMyError = actionError != null && actionError.playerId === playerId;

  // ── Route screens ──
  const { screen, screenKey } = (() => {
    if (state.status === "ruleset_picker") {
      return {
        screen: <CatalogScreen state={state} sendAction={sendAction} />,
        screenKey: "catalog",
      };
    }
    if (state.status === "lobby") {
      return {
        screen: (
          <LobbyScreen
            state={state}
            sendAction={sendAction}
            playerId={playerId}
            onChangeName={onChangeName}
          />
        ),
        screenKey: "lobby",
      };
    }
    if (!playerView) {
      return {
        screen: <WaitingScreen message="Loading game..." />,
        screenKey: "waiting",
      };
    }
    if (state.status === "game:finished") {
      return {
        screen: <ResultScreen playerView={playerView} />,
        screenKey: "result",
      };
    }
    return {
      screen: (
        <>
          <PlayingScreen
            playerView={playerView}
            validActions={validActions}
            sendActionWithResult={sendActionWithResult}
            playableCardIds={playableCardIds}
          />
          <Toast
            message={isMyError ? actionError.reason : null}
            triggerKey={isMyError ? actionError.timestamp : 0}
          />
        </>
      ),
      screenKey: "playing",
    };
  })();

  return (
    <>
      <ConnectionIndicator status={status} />
      <ScreenTransition key={screenKey}>{screen}</ScreenTransition>
    </>
  );
}
