// ─── useWakeLock ───────────────────────────────────────────────────
// Keeps the phone's screen on while `enabled` — for the whole time a
// player sits in a room. A locked phone drops its connection and has to
// rejoin, which in a turn-based game means holding up the table.
//
// The browser releases the lock whenever the page is hidden (switching
// apps, locking the phone by hand), so it is taken again each time the
// page becomes visible. Browsers without the API (iOS before 16.4) simply
// get no lock; that is not an error worth showing.

import { useEffect } from "react";

export function useWakeLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || !("wakeLock" in navigator)) return;

    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquire = async (): Promise<void> => {
      if (document.visibilityState !== "visible" || sentinel !== null) return;
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (cancelled) {
          await lock.release();
          return;
        }
        sentinel = lock;
        lock.addEventListener("release", () => {
          if (sentinel === lock) sentinel = null;
        });
      } catch (error) {
        // Refused (low battery, not allowed in this context): the screen
        // just follows the phone's own timeout.
        console.warn("[wake-lock] not granted:", error);
      }
    };

    const onVisibilityChange = (): void => {
      void acquire();
    };

    void acquire();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      void sentinel?.release();
      sentinel = null;
    };
  }, [enabled]);
}
