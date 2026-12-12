// ─── No-Scroll Regression ──────────────────────────────────────────
// The phone controller's game screen must fit a phone without scrolling:
// the page itself never scrolls, and the player's own hand and every
// action button are fully on screen. Only the table area (other seats,
// dealer) may scroll inside itself when there are many players.
//
// Each scenario is a real game built by the preview page
// (src/preview/fixtures.ts) with a fixed seed, seen by player 0.

import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

// ─── Matrix ────────────────────────────────────────────────────────

interface Scenario {
  readonly name: string;
  readonly query: string;
}

/** Every ruleset at its most seats (capped at 6) right after the deal. */
const START_SCENARIOS: readonly Scenario[] = [
  "blackjack",
  "crazy-eights",
  "go-fish",
  "hearts",
  "war",
].map((slug) => ({ name: `${slug} start`, query: `ruleset=${slug}&scenario=start` }));

const SCENARIOS: readonly Scenario[] = [
  ...START_SCENARIOS,
  { name: "blackjack hit to 6 cards", query: "ruleset=blackjack&scenario=hit&cards=6" },
  { name: "blackjack round end", query: "ruleset=blackjack&scenario=round-end&cards=6" },
];

/** iPhone in Chrome, a smaller iPhone, and an older small phone. */
const VIEWPORTS: readonly { readonly width: number; readonly height: number }[] = [
  { width: 402, height: 680 },
  { width: 390, height: 664 },
  { width: 375, height: 600 },
];

/** Sub-pixel rounding allowance. */
const EPSILON_PX = 0.5;

/** Smallest box counted as a card when locating the player's own zones. */
const CARD_MIN_HEIGHT_PX = 40;
const CARD_MIN_WIDTH_PX = 24;

// ─── Page Probes ───────────────────────────────────────────────────

interface Box {
  readonly what: string;
  readonly top: number;
  readonly left: number;
  readonly bottom: number;
  readonly right: number;
}

interface OwnZone {
  readonly label: string;
  /** Card-sized elements found in the zone; 0 means the probe lost the cards. */
  readonly cardElements: number;
}

interface Measurements {
  readonly innerWidth: number;
  readonly innerHeight: number;
  readonly scrollHeights: Readonly<Record<string, number>>;
  readonly scrollWidths: Readonly<Record<string, number>>;
  readonly ownZones: readonly OwnZone[];
  readonly boxes: readonly Box[];
}

/** Waits for the preview to render and for one-shot entry animations to end. */
async function openScenario(page: Page, query: string): Promise<void> {
  await page.goto(`/preview.html?${query}`);
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-preview", /ready|error/);
  const failure = page.getByRole("alert");
  if (await failure.isVisible()) {
    throw new Error(`Preview fixture failed: ${await failure.textContent()}`);
  }
  await page.evaluate(async () => {
    const finite = document
      .getAnimations()
      .filter((a) => a.effect?.getComputedTiming().endTime !== Number.POSITIVE_INFINITY);
    await Promise.all(finite.map((a) => a.finished.catch(() => undefined)));
  });
}

/**
 * Reads scroll sizes and the boxes that must be on screen: each of the
 * player's own zones (label "Your …", then the cards row after it, and every
 * element in that row) and every visible button.
 */
function measure(page: Page): Promise<Measurements> {
  // The callback runs in the page: module constants must be passed in.
  const cardMin = { height: CARD_MIN_HEIGHT_PX, width: CARD_MIN_WIDTH_PX };
  return page.evaluate((min): Measurements => {
    const toBox = (what: string, el: Element): Box => {
      const r = el.getBoundingClientRect();
      return { what, top: r.top, left: r.left, bottom: r.bottom, right: r.right };
    };
    const isRendered = (el: Element): boolean => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
    };

    const root = document.getElementById("root");
    const scrolling = document.scrollingElement;
    const sized: Readonly<Record<string, Element | null>> = {
      "document.scrollingElement": scrolling,
      body: document.body,
      "#root": root,
    };
    const scrollHeights: Record<string, number> = {};
    const scrollWidths: Record<string, number> = {};
    for (const [name, el] of Object.entries(sized)) {
      scrollHeights[name] = el?.scrollHeight ?? Number.NaN;
      scrollWidths[name] = el?.scrollWidth ?? Number.NaN;
    }

    const boxes: Box[] = [];
    const ownZones: OwnZone[] = [];

    // A card is the only thing in a zone this big; labels and value badges
    // are smaller.
    const isCardSized = (el: Element): boolean => {
      const r = el.getBoundingClientRect();
      return r.height >= min.height && r.width >= min.width;
    };

    // HandViewer marks each of the player's own zones (its label and its
    // cards: a hand fan, books, a face-down deck) with data-testid="own-zone".
    for (const zone of Array.from(document.querySelectorAll('[data-testid="own-zone"]'))) {
      const text = zone.textContent?.trim().slice(0, 40) || "(unlabelled zone)";
      const cards = Array.from(zone.querySelectorAll("*")).filter(isCardSized);

      ownZones.push({ label: text, cardElements: cards.length });
      boxes.push(toBox(`"${text}" zone`, zone));
      Array.from(zone.querySelectorAll("*"))
        .filter(isRendered)
        .forEach((el, i) => {
          boxes.push(toBox(`"${text}" zone element #${i} ("${el.textContent?.trim() ?? ""}")`, el));
        });
    }

    for (const button of Array.from(document.querySelectorAll("button"))) {
      if (!isRendered(button)) continue;
      boxes.push(toBox(`button "${button.textContent?.trim() ?? ""}"`, button));
    }

    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      scrollHeights,
      scrollWidths,
      ownZones,
      boxes,
    };
  }, cardMin);
}

/** Human-readable overflow problems, with how many px each one is off by. */
function findProblems(m: Measurements): readonly string[] {
  const problems: string[] = [];

  for (const [name, height] of Object.entries(m.scrollHeights)) {
    if (!(height <= m.innerHeight + EPSILON_PX)) {
      problems.push(
        `${name} scrollHeight ${height} > innerHeight ${m.innerHeight} (+${height - m.innerHeight}px)`,
      );
    }
  }
  for (const [name, width] of Object.entries(m.scrollWidths)) {
    if (!(width <= m.innerWidth + EPSILON_PX)) {
      problems.push(
        `${name} scrollWidth ${width} > innerWidth ${m.innerWidth} (+${width - m.innerWidth}px)`,
      );
    }
  }

  for (const box of m.boxes) {
    const off: string[] = [];
    if (box.top < -EPSILON_PX) off.push(`top ${-box.top}px above`);
    if (box.left < -EPSILON_PX) off.push(`left ${-box.left}px off`);
    if (box.bottom > m.innerHeight + EPSILON_PX) {
      off.push(`bottom ${box.bottom - m.innerHeight}px below`);
    }
    if (box.right > m.innerWidth + EPSILON_PX) {
      off.push(`right ${box.right - m.innerWidth}px off`);
    }
    if (off.length > 0) problems.push(`${box.what} outside the viewport: ${off.join(", ")}`);
  }

  return problems;
}

// ─── Tests ─────────────────────────────────────────────────────────

for (const viewport of VIEWPORTS) {
  test.describe(`${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });

    for (const scenario of SCENARIOS) {
      test(`${scenario.name} fits without scrolling`, async ({ page }) => {
        await openScenario(page, scenario.query);
        const m = await measure(page);

        // Every scenario deals the player something: a hand, or War's deck.
        expect(m.ownZones.length, "own zones found").toBeGreaterThan(0);
        for (const zone of m.ownZones) {
          expect(zone.cardElements, `cards found in "${zone.label}"`).toBeGreaterThan(0);
        }
        expect(findProblems(m)).toEqual([]);
      });
    }
  });
}
