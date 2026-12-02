import { useEffect, useState, useSyncExternalStore } from "react";
import { RelayDisplayHost, RelayError, type RelayDisplayStatus } from "@couch-kit/display";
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
  // The relay assigns the code — it is the only party that can tell whether a
  // code is already taken — so it arrives a round trip after connecting.
  const [roomId, setRoomId] = useState<string | null>(null);
  const [status, setStatus] = useState<RelayDisplayStatus>("connecting");
  // How the room ended, for the banner: a refused or unreachable relay, a
  // room taken over by another tab, and an expired room need different words.
  const [closure, setClosure] = useState<RoomClosureFacts>({
    wasOpen: false,
    errorCode: null,
    errorMessage: null,
  });
  const [display] = useState(() => {
    const display = new RelayDisplayHost<HostGameState, HostAction>({
      url: RELAY_URL,
      onRoomCode: setRoomId,
      onStatusChange: (next) => {
        setStatus(next);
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
      // Reducer, action guard and per-player projection: see createHostRuntimeConfig.
      ...createHostRuntimeConfig(),
    });
    return display;
  });

  useEffect(() => () => display.stop(), [display]);

  const state = useSyncExternalStore(display.subscribe, display.getState);

  // Host-side ruleset orchestration (seeds built-ins, handles install/uninstall
  // requested by phones) — the same hooks the Android TV host runs. A failed
  // install would otherwise only flip the phone's button back to "Get".
  const syncNotice = useSyncErrorNotice(useRulesetSync(rulesetStore, state, display.dispatch));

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
      <ScreenRouter state={state} dispatch={display.dispatch} joinUrl={joinUrl} roomId={roomId} />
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
