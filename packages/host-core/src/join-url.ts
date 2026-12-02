// ─── Join URL ──────────────────────────────────────────────────────
// How the TV presents the address phones join at. couch-kit's host gives
// `http://<tv-ip>:<port>/index.html`, or `http://localhost:...` when it could
// not read the TV's IP address (no network yet) — a QR code no phone can use.

/** What to show for the TV's join address. */
export type JoinUrlView =
  | { readonly kind: "starting" }
  | { readonly kind: "ready"; readonly url: string; readonly label: string }
  | { readonly kind: "no_network"; readonly message: string };

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0", "[::1]"]);

/**
 * @param serverUrl - `useGameHost().serverUrl`; null while the server starts.
 */
export function describeJoinUrl(serverUrl: string | null): JoinUrlView {
  if (serverUrl === null) return { kind: "starting" };

  let parsed: URL;
  try {
    parsed = new URL(serverUrl);
  } catch {
    return { kind: "ready", url: serverUrl, label: serverUrl };
  }

  if (LOOPBACK_HOSTS.has(parsed.hostname)) {
    return {
      kind: "no_network",
      message: "No network. Connect the TV to Wi-Fi, then restart the app.",
    };
  }

  // Drop the scheme so it is short to type. The path stays: the TV serves
  // the controller only at /index.html, not at /.
  return { kind: "ready", url: serverUrl, label: `${parsed.host}${parsed.pathname}` };
}
