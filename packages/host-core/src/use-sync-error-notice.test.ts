// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { RulesetSyncStatus } from "./use-ruleset-sync";
import { pickSyncError, useSyncErrorNotice } from "./use-sync-error-notice";

const OK: RulesetSyncStatus = { loadError: null, installError: null, uninstallError: null };

// ─── pickSyncError ─────────────────────────────────────────────────

describe("pickSyncError", () => {
  it("prefers a phone's failed install, then uninstall, then the load", () => {
    expect(pickSyncError({ loadError: "L", installError: "I", uninstallError: "U" })).toBe("I");
    expect(pickSyncError({ loadError: "L", installError: null, uninstallError: "U" })).toBe("U");
    expect(pickSyncError({ ...OK, loadError: "L" })).toBe("L");
    expect(pickSyncError(OK)).toBeNull();
  });
});

// ─── useSyncErrorNotice ────────────────────────────────────────────

describe("useSyncErrorNotice", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("shows a new error, then hides it after the duration", () => {
    const { result, rerender } = renderHook(({ status }) => useSyncErrorNotice(status, 1000), {
      initialProps: { status: OK },
    });
    expect(result.current).toBeNull();

    rerender({ status: { ...OK, installError: "Ruleset rejected" } });
    expect(result.current).toBe("Ruleset rejected");

    act(() => vi.advanceTimersByTime(1000));
    expect(result.current).toBeNull();
  });

  it("does not bring back an error that merely stays set", () => {
    const failed = { ...OK, installError: "Ruleset rejected" };
    const { result, rerender } = renderHook(({ status }) => useSyncErrorNotice(status, 1000), {
      initialProps: { status: failed },
    });
    act(() => vi.advanceTimersByTime(1000));

    rerender({ status: { ...failed } });
    expect(result.current).toBeNull();
  });

  it("shows a different error even while one is showing", () => {
    const { result, rerender } = renderHook(({ status }) => useSyncErrorNotice(status, 1000), {
      initialProps: { status: { ...OK, installError: "First" } },
    });
    act(() => vi.advanceTimersByTime(500));

    rerender({ status: { ...OK, installError: "Second" } });
    expect(result.current).toBe("Second");
    act(() => vi.advanceTimersByTime(999));
    expect(result.current).toBe("Second");
  });
});
