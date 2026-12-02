// ─── Connecting Screen ─────────────────────────────────────────────
// Shows spinner and connection status until this phone has joined. While
// disconnected it offers a manual reconnect: couch-kit stops retrying after
// its budget, and a spinner alone would then wait forever.

import type React from "react";
import type { CSSProperties } from "react";
import { canReconnect, type ClientStatus } from "../lib/connection-view.js";

interface ConnectingScreenProps {
  readonly status: ClientStatus;
  readonly onReconnect: () => void;
}

const containerStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  height: "100%",
  padding: 24,
  textAlign: "center",
};

const spinnerStyle: CSSProperties = {
  width: 48,
  height: 48,
  border: "4px solid var(--color-surface-raised)",
  borderTopColor: "var(--color-accent)",
  borderRadius: "50%",
  animation: "spin 0.8s linear infinite",
  marginBottom: 24,
};

const titleStyle: CSSProperties = {
  fontSize: 20,
  fontWeight: 600,
  marginBottom: 8,
};

const subtitleStyle: CSSProperties = {
  color: "var(--color-text-muted)",
  fontSize: 14,
  animation: "pulse 1.5s ease-in-out infinite",
};

const buttonStyle: CSSProperties = {
  marginTop: 20,
  fontSize: 16,
  fontWeight: 600,
  padding: "12px 24px",
  minHeight: 44,
  borderRadius: 12,
  border: "none",
  backgroundColor: "var(--color-accent)",
  color: "white",
  cursor: "pointer",
};

const STATUS_TEXT: Record<ClientStatus, string> = {
  connecting: "Connecting to TV...",
  connected: "Joining game...",
  disconnected: "Connection lost",
  error: "Connection error",
};

export function ConnectingScreen({
  status,
  onReconnect,
}: ConnectingScreenProps): React.JSX.Element {
  const isDisconnected = canReconnect(status);

  return (
    <div style={containerStyle} role="status" aria-live="polite">
      {!isDisconnected && <div style={spinnerStyle} />}
      <p style={titleStyle}>{STATUS_TEXT[status]}</p>
      {isDisconnected ? (
        <button type="button" style={buttonStyle} onClick={onReconnect}>
          Reconnect
        </button>
      ) : (
        status === "connecting" && <p style={subtitleStyle}>Make sure you're on the TV's Wi-Fi</p>
      )}
    </div>
  );
}
