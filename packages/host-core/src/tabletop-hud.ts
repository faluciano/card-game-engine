// ─── Tabletop HUD & Card Craft Helpers ─────────────────────────────
// Framework-free derivations that make every shipped game feel alive
// without coupling renderers to engine internals: Blackjack live hand
// totals, game status pills (Hearts broken, War pot, Go Fish catches),
// and playing-card metadata (court emblems, rank sorting, book grouping).

import type { Card, Player } from "@card-engine/shared";

// ─── Card Craft Metadata ───────────────────────────────────────────

const COURT_RANKS: ReadonlySet<string> = new Set(["J", "Q", "K"]);

const COURT_EMBLEMS: Readonly<Record<string, string>> = {
  J: "⚜",
  Q: "♛",
  K: "♚",
  A: "✦",
};

/** True for Jack, Queen, and King face cards. */
export function isCourtRank(rank: string): boolean {
  return COURT_RANKS.has(rank);
}

/** Decorative centerpiece glyph for court cards and Aces; null for number cards. */
export function courtEmblem(rank: string): string | null {
  return COURT_EMBLEMS[rank] ?? null;
}

// ─── Blackjack Hand Total ──────────────────────────────────────────

export interface BlackjackHandSummary {
  /** Best non-bust total (or lowest total when busted). */
  readonly total: number;
  /** True when an Ace is currently counted as 11. */
  readonly soft: boolean;
  /** True for a natural 2-card 21. */
  readonly isBlackjack: boolean;
  /** True when the total exceeds 21. */
  readonly isBust: boolean;
  /** True when at least one card in the hand is hidden / face-down. */
  readonly hasHiddenCards: boolean;
  /** Concise formatted label, e.g. "21 ★", "7 / 17", "BUST · 24", or "18". */
  readonly label: string;
}

function blackjackCardValue(rank: string): number {
  if (rank === "A") return 11;
  if (rank === "K" || rank === "Q" || rank === "J") return 10;
  const parsed = Number(rank);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Computes the optimal Blackjack value for visible cards in a hand.
 * Returns null when there are no visible cards.
 */
export function computeBlackjackTotal(
  cards: readonly (Card | null)[],
): BlackjackHandSummary | null {
  let visibleCount = 0;
  let hasHiddenCards = false;
  let total = 0;
  let aces = 0;

  for (const card of cards) {
    if (card === null || !card.faceUp) {
      hasHiddenCards = true;
      continue;
    }
    visibleCount += 1;
    total += blackjackCardValue(card.rank);
    if (card.rank === "A") aces += 1;
  }

  if (visibleCount === 0) return null;

  let softAces = aces;
  while (total > 21 && softAces > 0) {
    total -= 10;
    softAces -= 1;
  }

  const soft = softAces > 0 && total <= 21;
  const isBust = total > 21;
  const isBlackjack = !hasHiddenCards && cards.length === 2 && total === 21;

  let label: string;
  if (isBlackjack) {
    label = "21 ★";
  } else if (isBust) {
    label = `BUST · ${total}`;
  } else if (soft && total < 21) {
    label = `${total - 10} / ${total}`;
  } else if (hasHiddenCards) {
    label = `${total}+`;
  } else {
    label = String(total);
  }

  return { total, soft, isBlackjack, isBust, hasHiddenCards, label };
}

/**
 * Heuristic check for whether a game is Blackjack-style (has a dealer_hand
 * zone), so renderers can show live 21 hand totals without hardcoding slugs.
 */
export function isBlackjackTable(zoneNames: readonly string[]): boolean {
  return zoneNames.includes("dealer_hand");
}

// ─── Live Game HUD Badges ──────────────────────────────────────────

export type HudBadgeTone = "neutral" | "gold" | "danger" | "success" | "info";

export interface HudBadge {
  readonly id: string;
  readonly label: string;
  readonly tone: HudBadgeTone;
  readonly pulse?: boolean;
}

export interface GameHudInput {
  readonly variables: Readonly<Record<string, number>>;
  readonly stringVariables: Readonly<Record<string, string>>;
  readonly zoneCounts: Readonly<Record<string, number>>;
  readonly players: readonly Player[];
}

/**
 * Derives concise, high-signal gameplay badges from declarative variables
 * and zone counts across Hearts, War, Go Fish, and other rulesets.
 */
export function getGameHudBadges({
  variables,
  stringVariables,
  zoneCounts,
  players,
}: GameHudInput): readonly HudBadge[] {
  const badges: HudBadge[] = [];

  // Hearts: hearts broken status + trick progress
  if ("hearts_broken" in variables) {
    const broken = (variables.hearts_broken ?? 0) === 1;
    badges.push({
      id: "hearts_broken",
      label: broken ? "♥ Hearts Broken" : "♥ Hearts Locked",
      tone: broken ? "danger" : "neutral",
    });
  }
  if ("tricks_played" in variables) {
    const played = variables.tricks_played ?? 0;
    badges.push({
      id: "tricks_played",
      label: `Trick ${Math.min(played + 1, 13)} / 13`,
      tone: "info",
    });
  }

  // War: war pot alert + battle counter
  const potCount = zoneCounts.pot ?? 0;
  if (potCount > 0) {
    badges.push({
      id: "war_pot",
      label: `⚔ WAR! Pot: ${potCount}`,
      tone: "gold",
      pulse: true,
    });
  }
  if ("battles" in variables && (variables.battles ?? 0) > 0) {
    const battles = variables.battles ?? 0;
    const wars = variables.wars ?? 0;
    badges.push({
      id: "war_battles",
      label: wars > 0 ? `Battle #${battles} · ${wars} Wars` : `Battle #${battles}`,
      tone: "neutral",
    });
  }

  // Go Fish: books progress + last catch callout
  const bookZones = Object.entries(zoneCounts).filter(([name]) => /^books:\d+$/.test(name));
  if (bookZones.length > 0) {
    const totalBooks = bookZones.reduce((sum, [, count]) => sum + Math.floor(count / 4), 0);
    badges.push({
      id: "gofish_books",
      label: `Books ${totalBooks} / 13`,
      tone: "gold",
    });
  }

  const askedRank = stringVariables.asked_rank ?? "";
  const targetIndex = variables.target ?? -1;
  if (askedRank !== "" && targetIndex >= 0 && targetIndex < players.length) {
    const targetName = players[targetIndex]?.name ?? "Opponent";
    badges.push({
      id: "gofish_ask",
      label: `Asking ${targetName} for ${askedRank}s`,
      tone: "info",
      pulse: true,
    });
  } else if ("last_catch" in variables && (variables.last_catch ?? 0) > 0) {
    const caught = variables.last_catch ?? 0;
    badges.push({
      id: "gofish_catch",
      label: `Caught ${caught} ${caught === 1 ? "card" : "cards"}!`,
      tone: "success",
    });
  }

  return badges;
}

// ─── Book Grouping (Go Fish) ───────────────────────────────────────

export interface RankBook {
  readonly rank: string;
  readonly cards: readonly Card[];
}

/**
 * Groups visible cards in a "books" zone by rank so a player's completed
 * sets of four display as compact stacked books instead of a wide card grid.
 */
export function groupCardsIntoBooks(cards: readonly (Card | null)[]): readonly RankBook[] {
  const byRank = new Map<string, Card[]>();
  for (const card of cards) {
    if (!card) continue;
    const list = byRank.get(card.rank);
    if (list) {
      list.push(card);
    } else {
      byRank.set(card.rank, [card]);
    }
  }
  return Array.from(byRank.entries()).map(([rank, grouped]) => ({
    rank,
    cards: grouped,
  }));
}
