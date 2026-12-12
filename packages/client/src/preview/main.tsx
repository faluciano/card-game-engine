// ─── Preview Entry ─────────────────────────────────────────────────
// Dev-only page (preview.html, served by `vite` but never built) that
// renders PlayingScreen from a real-engine fixture, so the game screen can
// be looked at — and tested for scrolling — without a TV host or relay.
//
//   /preview.html                                        → scenario index
//   /preview.html?ruleset=blackjack&players=4&scenario=start
//   /preview.html?ruleset=blackjack&scenario=hit&cards=6
//   /preview.html?ruleset=blackjack&scenario=round-end
//
// When the screen is up, <html data-preview="ready">; if the fixture could
// not be built, <html data-preview="error"> and the reason is shown.

import type React from "react";
import type { CSSProperties } from "react";
import { StrictMode, useEffect } from "react";
import ReactDOM from "react-dom/client";
import type { SendActionWithResult } from "../hooks/useGameActionSender.js";
import type { PreviewFixture } from "./fixtures.js";
import { PlayingScreen } from "../screens/PlayingScreen.js";
import { ConnectionIndicator } from "../components/ConnectionIndicator.js";
import { ScreenTransition } from "../components/ScreenTransition.js";
import {
  PREVIEW_SCENARIOS,
  buildPreviewFixture,
  listPreviewRulesets,
  parsePreviewQuery,
} from "./fixtures.js";
import "../styles.css";

// ─── Helpers ───────────────────────────────────────────────────────

/** Moves go nowhere: there is no host behind the preview. */
const sendNowhere: SendActionWithResult = async () => ({ ok: true });

function markPreview(state: "ready" | "error"): void {
  document.documentElement.dataset.preview = state;
}

// ─── Components ────────────────────────────────────────────────────

interface PreviewScreenProps {
  readonly fixture: PreviewFixture;
}

function PreviewScreen({ fixture }: PreviewScreenProps): React.JSX.Element {
  useEffect(() => {
    document.title = `Preview · ${fixture.summary}`;
    markPreview("ready");
  }, [fixture]);

  // Same tree App renders for an in-progress game.
  return (
    <>
      <ConnectionIndicator status="connected" onReconnect={() => {}} />
      <ScreenTransition>
        <PlayingScreen
          playerView={fixture.playerView}
          validActions={fixture.validActions}
          sendActionWithResult={sendNowhere}
          playableCardIds={fixture.playableCardIds}
          ruleset={fixture.ruleset}
        />
      </ScreenTransition>
    </>
  );
}

const pageStyle: CSSProperties = {
  height: "100%",
  overflowY: "auto",
  padding: 16,
  display: "flex",
  flexDirection: "column",
  gap: 12,
  fontSize: 14,
};

const linkStyle: CSSProperties = { color: "var(--color-accent)" };

function PreviewIndex(): React.JSX.Element {
  const links: { readonly href: string; readonly label: string }[] = [];
  for (const slug of listPreviewRulesets()) {
    links.push({ href: `?ruleset=${slug}&scenario=start`, label: `${slug} · start (max seats)` });
  }
  for (const scenario of PREVIEW_SCENARIOS) {
    if (scenario === "start") continue;
    links.push({
      href: `?ruleset=blackjack&scenario=${scenario}`,
      label: `blackjack · ${scenario}`,
    });
  }

  return (
    <div style={pageStyle}>
      <h1 style={{ fontSize: 18 }}>PlayingScreen preview</h1>
      <p>
        Query: <code>ruleset</code>, <code>players</code>, <code>scenario</code> (
        {PREVIEW_SCENARIOS.join(" | ")}), <code>cards</code>, <code>seed</code>.
      </p>
      <ul style={{ paddingLeft: 20, display: "flex", flexDirection: "column", gap: 6 }}>
        {links.map(({ href, label }) => (
          <li key={href}>
            <a style={linkStyle} href={href}>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface PreviewErrorProps {
  readonly message: string;
}

function PreviewError({ message }: PreviewErrorProps): React.JSX.Element {
  useEffect(() => markPreview("error"), []);
  return (
    <pre
      role="alert"
      style={{ ...pageStyle, whiteSpace: "pre-wrap", color: "var(--color-danger)" }}
    >
      {message}
    </pre>
  );
}

// ─── Mount ─────────────────────────────────────────────────────────

async function renderPreview(): Promise<React.JSX.Element> {
  try {
    const request = parsePreviewQuery(window.location.search);
    if (request === null) return <PreviewIndex />;
    const fixture = await buildPreviewFixture(request);
    return <PreviewScreen fixture={fixture} />;
  } catch (error) {
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    return <PreviewError message={message} />;
  }
}

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Root element #root not found in document");

const root = ReactDOM.createRoot(rootElement);
void renderPreview().then((element) => {
  root.render(<StrictMode>{element}</StrictMode>);
});
