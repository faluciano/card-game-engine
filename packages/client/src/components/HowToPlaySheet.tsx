// ─── How To Play Sheet ─────────────────────────────────────────────
// The game's rules in a sheet that slides up from the bottom, opened from
// the game header or the lobby. Closes on backdrop tap, the Close button,
// or Escape. The game keeps running underneath.

import type React from "react";
import type { CSSProperties } from "react";
import { useEffect, useRef } from "react";

interface HowToPlaySheetProps {
  readonly gameName: string;
  readonly description?: string;
  readonly instructions: readonly string[];
  readonly onClose: () => void;
}

// ─── Styles ────────────────────────────────────────────────────────

const overlayStyle: CSSProperties = {
  position: "fixed",
  inset: 0,
  backgroundColor: "rgba(0, 0, 0, 0.7)",
  display: "flex",
  alignItems: "flex-end",
  justifyContent: "center",
  zIndex: 1100,
  animation: "fadeIn 0.15s ease-out",
};

const sheetStyle: CSSProperties = {
  width: "100%",
  maxWidth: 520,
  maxHeight: "85dvh",
  display: "flex",
  flexDirection: "column",
  backgroundColor: "var(--color-surface)",
  borderRadius: "var(--radius-xl) var(--radius-xl) 0 0",
  paddingBottom: "env(safe-area-inset-bottom)",
  animation: "slideUp 0.2s ease-out",
};

const headerStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
  padding: "16px 16px 8px",
  flexShrink: 0,
};

const titleStyle: CSSProperties = {
  fontSize: 18,
  fontWeight: 700,
};

const closeStyle: CSSProperties = {
  minHeight: 36,
  padding: "6px 14px",
  border: "none",
  borderRadius: "var(--radius-pill)",
  backgroundColor: "var(--color-surface-raised)",
  color: "var(--color-text)",
  fontSize: 14,
  fontWeight: 600,
  fontFamily: "inherit",
  cursor: "pointer",
};

const bodyStyle: CSSProperties = {
  overflowY: "auto",
  overscrollBehavior: "contain",
  padding: "0 16px 20px",
  display: "flex",
  flexDirection: "column",
  gap: 12,
  // The page disables text selection for taps; rules are worth copying.
  userSelect: "text",
  WebkitUserSelect: "text",
};

const descriptionStyle: CSSProperties = {
  fontSize: 14,
  lineHeight: 1.45,
  color: "var(--color-text-muted)",
};

const listStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 10,
  paddingLeft: 22,
  fontSize: 15,
  lineHeight: 1.45,
};

// ─── Component ─────────────────────────────────────────────────────

export function HowToPlaySheet({
  gameName,
  description,
  instructions,
  onClose,
}: HowToPlaySheetProps): React.JSX.Element {
  const closeRef = useRef<HTMLButtonElement>(null);

  // Move focus into the sheet so Escape reaches the handler, and hand it
  // back to the button that opened it when the sheet unmounts.
  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    return () => {
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, []);

  return (
    <div
      style={overlayStyle}
      role="dialog"
      aria-label={`How to play ${gameName}`}
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div style={sheetStyle}>
        <div style={headerStyle}>
          <h2 style={titleStyle}>How to play {gameName}</h2>
          <button ref={closeRef} type="button" style={closeStyle} onClick={onClose}>
            Close
          </button>
        </div>
        <div style={bodyStyle}>
          {description && <p style={descriptionStyle}>{description}</p>}
          <ol style={listStyle}>
            {instructions.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
