// ─── App ───────────────────────────────────────────────────────────
// Root component for the phone controller client.
// Gates on player name entry, then connects to the TV host via
// CouchKit's useGameClient hook. Routes screens based on connection
// status and game state.

import type React from "react";
import { useMemo, useState } from "react";
import type { ConnectableAutoTransport } from "@couch-kit/client";
import {
  useGameClient,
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
import { RefusedScreen } from "./screens/RefusedScreen.js";
import { Toast } from "./components/Toast.js";
import { ConnectionIndicator } from "./components/ConnectionIndicator.js";
import { ScreenTransition } from "./components/ScreenTransition.js";
import { useWakeLock } from "./hooks/useWakeLock.js";
import { chooseControllerTransport } from "./lib/controller-transport.js";
import { chooseConnectionScreen } from "./lib/connection-view.js";
import { toHostRefusal, type HostRefusal } from "./lib/host-refusal.js";

const STORAGE_KEY = "ck_player_name";

// The relay that carries the room (`?room=CODE`) between the phones and the
// browser display. A controller the TV served joins the TV directly instead. Fixed at build time on purpose: a `?relay=` link would let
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

  // Scanning the TV's QR code opens this page from the TV itself, which
  // selects the TV's game server; a room code selects the relay. With
  // neither (a hosted page and no code) there is nothing to connect to, so
  // ask for a code rather than mount a client that can only fail.
  const transport = useMemo(
    () => chooseControllerTransport({ relayUrl: RELAY_URL, roomId }),
    [roomId],
  );
  if (transport.kind === "none") return <JoinScreen onJoin={setRoomId} />;

  return <NameGate key={transport.connectionKey} transport={transport} onRejoin={setRoomId} />;
}

// ─── Name Gate ─────────────────────────────────────────────────────

function NameGate({
  transport,
  onRejoin,
}: {
  readonly transport: ConnectableAutoTransport;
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
      transport={transport}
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
  readonly transport: ConnectableAutoTransport;
  readonly onRejoin: (code: string) => void;
  readonly playerName: string;
  readonly onChangeName: () => void;
}

function GameClient({
  transport,
  onRejoin,
  playerName,
  onChangeName,
}: GameClientProps): React.JSX.Element {
  // No reducer: the host projects state per player, so this client holds a
  // view rather than the whole game and cannot reduce over it. It renders what
  // the host sends — which is the point, since the cards it must not see are
  // never delivered.
  // The host refused this phone's JOIN or removed the player. couch-kit
  // reports it but keeps the socket (and, after a kick, would reconnect and
  // knock again), so stop the client and say why until the player retries.
  const [refusal, setRefusal] = useState<HostRefusal | null>(null);

  const {
    status,
    state,
    playerId,
    sendAction,
    sendActionWithResult,
    disconnectReason,
    disconnect,
    reconnect,
  } = useGameClient<HostClientView, HostAction>({
    initialState: EMPTY_CLIENT_VIEW,
    name: playerName,
    createTransport: transport.createTransport,
    // A new code connects to the new room at once, with a fresh retry budget.
    connectionKey: transport.connectionKey,
    onError: (error) => {
      const next = toHostRefusal(error);
      if (next === null) return;
      setRefusal(next);
      disconnect();
    },
  });

  const retryAfterRefusal = (): void => {
    setRefusal(null);
    reconnect();
  };

  // After a final relay error (wrong or expired code, a busy server) the
  // player may enter the same code again — say, once the display is up.
  // Setting an unchanged code changes nothing, so retry it explicitly.
  const roomId = transport.kind === "relay" ? transport.roomId : null;
  const handleJoin = (code: string): void => {
    setRefusal(null);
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

  // Keep the screen on while in a room, so the phone does not lock (and
  // drop off the table) while the player waits for their turn.
  useWakeLock(status === "connected");

  // ── Guards (after all hooks) ──
  // A room-level failure is terminal, so show what went wrong and let the
  // player retype the code — ConnectingScreen would spin forever.
  // A transient drop keeps `playerId`, so the game stays up (with the
  // indicator) while couch-kit reconnects; see chooseConnectionScreen.
  const connectionScreen = chooseConnectionScreen(playerId, joinError, refusal !== null);
  if (connectionScreen === "refused" && refusal !== null) {
    return <RefusedScreen refusal={refusal} onRetry={retryAfterRefusal} />;
  }
  if (connectionScreen === "join_error") {
    return <JoinScreen onJoin={handleJoin} error={joinError} />;
  }
  if (connectionScreen === "connecting" || !playerId) {
    return <ConnectingScreen status={status} onReconnect={reconnect} />;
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
            ruleset={state.screen.tag === "game_table" ? state.screen.ruleset : null}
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
      <ConnectionIndicator status={status} onReconnect={reconnect} />
      <ScreenTransition key={screenKey}>{screen}</ScreenTransition>
    </>
  );
}
