// ─── Refused Screen ────────────────────────────────────────────────
// The host would not seat this phone: it refused the JOIN (a game in
// progress, a full lobby) or removed the player. The client has stopped
// retrying, so this says why and leaves the next attempt to the player —
// a refused join usually succeeds once the round is over.

import type React from "react";
import type { CSSProperties } from "react";
import type { HostRefusal } from "../lib/host-refusal.js";

interface RefusedScreenProps {
  readonly refusal: HostRefusal;
  readonly onRetry: () => void;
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

const titleStyle: CSSProperties = {
  fontSize: 20,
  fontWeight: 600,
  marginBottom: 8,
};

const messageStyle: CSSProperties = {
  color: "var(--color-text-muted)",
  fontSize: 15,
  lineHeight: 1.4,
  maxWidth: "22rem",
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

export function RefusedScreen({ refusal, onRetry }: RefusedScreenProps): React.JSX.Element {
  return (
    <div style={containerStyle} role="alert">
      <p style={titleStyle}>{refusal.title}</p>
      <p style={messageStyle}>{refusal.message}</p>
      <button type="button" style={buttonStyle} onClick={onRetry}>
        {refusal.kind === "kicked" ? "Rejoin" : "Try again"}
      </button>
    </div>
  );
}
