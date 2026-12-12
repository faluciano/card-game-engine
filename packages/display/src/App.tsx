import { useMemo, useState } from "react";
import { RelayError } from "@couch-kit/display";
import { useRelayDisplayHost, type RelayDisplayHostOptions } from "@couch-kit/display/react";
import { createHostRuntimeConfig, type HostGameState, type HostAction } from "@card-engine/shared";
import {
  colors,
  describeRoomClosure,
  useRulesetSync,
  useSyncErrorNotice,
  type RoomClosureFacts,
} from "@card-engine/host-core";
import { ScreenRouter } from "./ScreenRouter.js";
import { RoomStatusBanner } from "./components/RoomStatusBanner.js";
import { rulesetStore } from "./storage/web-ruleset-store.js";

const RELAY_URL = import.meta.env.VITE_RELAY_URL ?? "wss://couch-kit-relay.faluciano.workers.dev";

// Base URL of the deployed controller. The join link appends `?room=CODE`.
const CONTROLLER_URL = import.meta.env.VITE_CONTROLLER_URL ?? "";

export function App(): React.JSX.Element {
  // Each room gets its own RelayDisplayHost. Once the relay closes a room,
  // starting a new one remounts DisplayRoom with a fresh host and code.
  const [roomGeneration, setRoomGeneration] = useState(0);
  return <DisplayRoom key={roomGeneration} onNewRoom={() => setRoomGeneration((n) => n + 1)} />;
}

// ─── Display Room ──────────────────────────────────────────────────

function DisplayRoom({ onNewRoom }: { readonly onNewRoom: () => void }): React.JSX.Element {
  // How the room ended, for the banner: a refused or unreachable relay, a
  // room taken over by another tab, and an expired room need different words.
  // Kept here rather than read from the hook's `error`, which clears once the
  // connection reopens: the banner explains how the room *ended*.
  const [closure, setClosure] = useState<RoomClosureFacts>({
    wasOpen: false,
    errorCode: null,
    errorMessage: null,
  });

  // The hook owns the RelayDisplayHost: it opens the socket in an effect and
  // stops it on cleanup, so StrictMode's double mount no longer tears down the
  // room. Callbacks and game config are read live; only `url` recreates it.
  const options = useMemo(
    (): RelayDisplayHostOptions<HostGameState, HostAction> => ({
      url: RELAY_URL,
      onStatusChange: (next) => {
        if (next === "open") setClosure((c) => (c.wasOpen ? c : { ...c, wasOpen: true }));
      },
      onError: (error) => {
        console.error("[display]", error);
        setClosure((c) => ({
          ...c,
          errorCode: error instanceof RelayError ? error.code : null,
          errorMessage: error.message,
        }));
      },
      // Reducer, action guard, join admission and per-player projection: see
      // createHostRuntimeConfig.
      ...createHostRuntimeConfig(),
    }),
    [],
  );
  // The relay assigns the code — it is the only party that can tell whether a
  // code is already taken — so `roomId` arrives a round trip after connecting.
  const { state, dispatch, roomCode: roomId, status } = useRelayDisplayHost(options);

  // Host-side ruleset orchestration (seeds built-ins, handles install/uninstall
  // requested by phones) — the same hooks the Android TV host runs. A failed
  // install would otherwise only flip the phone's button back to "Get".
  const syncNotice = useSyncErrorNotice(useRulesetSync(rulesetStore, state, dispatch));

  const joinUrl =
    CONTROLLER_URL && roomId
      ? `${CONTROLLER_URL}${CONTROLLER_URL.includes("?") ? "&" : "?"}room=${roomId}`
      : null;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100vh",
        backgroundColor: colors.bg,
        color: colors.text,
        fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
      }}
    >
      <RoomStatusBanner
        status={status}
        closedMessage={describeRoomClosure(closure)}
        onNewRoom={onNewRoom}
      />
      <ScreenRouter state={state} dispatch={dispatch} joinUrl={joinUrl} roomId={roomId} />
      {syncNotice !== null && (
        <div
          role="status"
          style={{
            position: "fixed",
            left: 32,
            right: 32,
            bottom: 24,
            padding: "14px 20px",
            borderRadius: 12,
            backgroundColor: colors.surfaceRaised,
            borderLeft: `6px solid ${colors.danger}`,
            fontSize: 18,
          }}
        >
          {syncNotice}
        </div>
      )}
    </div>
  );
}
