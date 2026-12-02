// ─── useSyncErrorNotice ────────────────────────────────────────────
// Turns useRulesetSync's sticky error fields into a transient notice for
// the host screen. Each hook keeps its last error until its next run, so
// showing them as-is would leave an old failure on the TV for good;
// instead, each new error is shown for a while and then hidden.

import { useEffect, useState } from "react";
import type { RulesetSyncStatus } from "./use-ruleset-sync";

/** How long a library error stays on screen. */
export const SYNC_ERROR_NOTICE_MS = 8000;

/**
 * The error to show for a sync status: a phone's failed install or
 * uninstall first (someone is waiting on it), then a failed library load.
 */
export function pickSyncError(status: RulesetSyncStatus): string | null {
  return status.installError ?? status.uninstallError ?? status.loadError;
}

/**
 * The library error to show right now, or null. A new error message shows
 * for `durationMs`; the same message staying set does not re-show it.
 */
export function useSyncErrorNotice(
  status: RulesetSyncStatus,
  durationMs: number = SYNC_ERROR_NOTICE_MS,
): string | null {
  const error = pickSyncError(status);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setNotice(error);
    if (error === null) return;
    const timer = setTimeout(() => setNotice(null), durationMs);
    return () => clearTimeout(timer);
  }, [error, durationMs]);

  return notice;
}
