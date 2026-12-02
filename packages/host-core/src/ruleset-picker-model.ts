// ─── Ruleset Picker Model ──────────────────────────────────────────
// Framework-free helpers for the "choose a game" screen shared by the
// TV host and the browser display: the library list (built-ins +
// imported), the store card actions, and the catalog install step.

import type { CardGameRuleset, CatalogGame, InstalledGame } from "@card-engine/shared";
import type { StoredRuleset } from "./ruleset-store";
import { formatZodIssues } from "./format-zod-issues";
import { CATALOG_BASE_URL } from "./use-catalog";

// ─── Types ─────────────────────────────────────────────────────────

export interface RulesetItem {
  readonly id: string | null;
  readonly ruleset: CardGameRuleset;
  readonly source: "built_in" | "imported";
  /** Stable list key: the stored id, or `builtin:<slug>` for built-ins. */
  readonly key: string;
}

export type PickerTab = "library" | "store";

export const PICKER_TABS: readonly { readonly key: PickerTab; readonly label: string }[] = [
  { key: "library", label: "My Games" },
  { key: "store", label: "Store" },
];

/**
 * A store card button. `busy` (an install in flight) is distinct from
 * `disabled` (BUILT-IN): the TV keeps a busy button focusable, so the
 * D-pad focus that pressed GET stays on the card while it installs instead
 * of falling to the next focusable control.
 */
export type StoreAction =
  | { readonly label: string; readonly variant: "primary" | "danger"; readonly onPress: () => void }
  | { readonly label: string; readonly variant: "disabled" | "busy"; readonly onPress?: undefined };

// ─── Library ───────────────────────────────────────────────────────

/** Built-ins first, then imported rulesets, in store order. */
export function buildRulesetItems(
  builtIn: readonly CardGameRuleset[],
  stored: readonly StoredRuleset[],
): readonly RulesetItem[] {
  const builtInItems: RulesetItem[] = builtIn.map((ruleset) => ({
    id: null,
    ruleset,
    source: "built_in",
    key: `builtin:${ruleset.meta.slug}`,
  }));
  const importedItems: RulesetItem[] = stored.map((s) => ({
    id: s.id,
    ruleset: s.ruleset,
    source: "imported",
    key: s.id,
  }));
  return [...builtInItems, ...importedItems];
}

/** "2 players" or "2–6 players". */
export function formatPlayerRange(players: { readonly min: number; readonly max: number }): string {
  if (players.min !== players.max) return `${players.min}–${players.max} players`;
  return players.min === 1 ? "1 player" : `${players.min} players`;
}

// ─── Store ─────────────────────────────────────────────────────────

export interface StoreCardInput {
  readonly game: CatalogGame;
  readonly installedVersion: string | null;
  readonly installing: boolean;
  readonly isBuiltIn: boolean;
  readonly onInstall: () => void;
  readonly onUninstall: () => void;
}

/** The buttons a store card offers for a game in its current state. */
export function getStoreActions({
  game,
  installedVersion,
  installing,
  isBuiltIn,
  onInstall,
  onUninstall,
}: StoreCardInput): readonly StoreAction[] {
  if (installing) return [{ label: "...", variant: "busy" }];

  const isInstalled = installedVersion !== null;
  if (!isInstalled) return [{ label: "GET", variant: "primary", onPress: onInstall }];

  const isUpdate = installedVersion !== game.version;
  return [
    ...(isUpdate ? [{ label: "UPDATE", variant: "primary", onPress: onInstall } as const] : []),
    ...(isBuiltIn
      ? isUpdate
        ? []
        : [{ label: "BUILT-IN", variant: "disabled" } as const]
      : [{ label: "REMOVE", variant: "danger", onPress: onUninstall } as const]),
  ];
}

/** Installed version of a catalog game, or null when not installed. */
export function findInstalledVersion(
  installedSlugs: readonly InstalledGame[],
  slug: string,
): string | null {
  return installedSlugs.find((s) => s.slug === slug)?.version ?? null;
}

/** Fetches and validates a catalog game's ruleset. Throws on any failure. */
export async function fetchCatalogRuleset(game: CatalogGame): Promise<CardGameRuleset> {
  const res = await fetch(`${CATALOG_BASE_URL}${game.file}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const raw: unknown = await res.json();
  // Loaded on demand so Zod stays off the display/host startup path.
  const { safeParseRuleset } = await import("@card-engine/shared/schema");
  const result = safeParseRuleset(raw);
  if (!result.success) throw new Error(formatZodIssues(result.error.issues));

  return result.data as CardGameRuleset;
}

/** Error banner shown when a store install fails. */
export function formatInstallError(game: CatalogGame, err: unknown): string {
  const message = err instanceof Error ? err.message : "Install failed";
  return `Could not install ${game.name}: ${message}`;
}
