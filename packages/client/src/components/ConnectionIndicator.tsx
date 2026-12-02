// ─── Connection Indicator ──────────────────────────────────────────
// Persistent connection health dot over the game. Shows green when
// connected, yellow with pulse when reconnecting, and red when disconnected,
// when it also becomes a "Reconnect" button.

import type React from "react";
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { canReconnect, type ClientStatus } from "../lib/connection-view.js";

interface ConnectionIndicatorProps {
  readonly status: ClientStatus;
  readonly onReconnect: () => void;
}

const containerStyle: CSSProperties = {
  position: "fixed",
  top: 8,
  right: 8,
  display: "flex",
  alignItems: "center",
  gap: 6,
  padding: "4px 10px",
  borderRadius: "var(--radius-pill)",
  backgroundColor: "rgba(0,0,0,0.6)",
  backdropFilter: "blur(4px)",
  fontSize: 11,
  fontWeight: 600,
  zIndex: 1000,
  transition: "opacity 0.5s",
  pointerEvents: "none",
};

const baseDotStyle: CSSProperties = {
  width: 8,
  height: 8,
  borderRadius: "50%",
  flexShrink: 0,
};

const greenDotStyle: CSSProperties = {
  ...baseDotStyle,
  backgroundColor: "#28a745",
};

const yellowDotStyle: CSSProperties = {
  ...baseDotStyle,
  backgroundColor: "#ffc107",
  animation: "pulse 1.5s ease-in-out infinite",
};

const redDotStyle: CSSProperties = {
  ...baseDotStyle,
  backgroundColor: "#dc3545",
};

const labelStyle: CSSProperties = {
  color: "#eaeaea",
  whiteSpace: "nowrap",
};

const buttonStyle: CSSProperties = {
  ...containerStyle,
  pointerEvents: "auto",
  border: "1px solid #dc3545",
  minHeight: 32,
  cursor: "pointer",
  fontFamily: "inherit",
};

const STATUS_CONFIG: Record<
  ClientStatus,
  { readonly dotStyle: CSSProperties; readonly label: string | null }
> = {
  connected: { dotStyle: greenDotStyle, label: null },
  connecting: { dotStyle: yellowDotStyle, label: "Reconnecting…" },
  disconnected: { dotStyle: redDotStyle, label: "Disconnected · Reconnect" },
  error: { dotStyle: redDotStyle, label: "Connection error · Reconnect" },
};

export function ConnectionIndicator({
  status,
  onReconnect,
}: ConnectionIndicatorProps): React.JSX.Element {
  const [dimmed, setDimmed] = useState(false);

  useEffect(() => {
    if (status !== "connected") {
      setDimmed(false);
      return;
    }

    const timer = setTimeout(() => setDimmed(true), 3000);
    return () => clearTimeout(timer);
  }, [status]);

  const { dotStyle, label } = STATUS_CONFIG[status];

  if (canReconnect(status)) {
    return (
      <button type="button" style={buttonStyle} onClick={onReconnect}>
        <span style={dotStyle} />
        <span style={labelStyle}>{label}</span>
      </button>
    );
  }

  return (
    <div style={{ ...containerStyle, opacity: dimmed ? 0.4 : 1 }}>
      <div style={dotStyle} />
      {label != null && <span style={labelStyle}>{label}</span>}
    </div>
  );
}
