// ─── Card Flight Layer ─────────────────────────────────────────────
// Renders parabolic 3D flying cards between source and destination zone
// DOM anchors whenever cards deal, play into discard/trick/battle, or
// get collected. Uses `diffCardTransitions` from `@card-engine/host-core`.

import type React from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Card, CardGameState } from "@card-engine/shared";
import {
  diffCardTransitions,
  getTableZone,
  snapshotCardLocations,
  type ZoneCardSnapshot,
} from "@card-engine/host-core";
import { TableCard3D } from "./TableCard3D.js";

interface CardFlightLayerProps {
  readonly engineState: CardGameState;
  readonly containerRef: React.RefObject<HTMLDivElement | null>;
}

interface ActiveFlight {
  readonly id: string;
  readonly card: Card;
  readonly fromX: number;
  readonly fromY: number;
  readonly toX: number;
  readonly toY: number;
  readonly delayMs: number;
}

const FLIGHT_DURATION_MS = 420;
const MAX_CONCURRENT_FLIGHTS = 10;

function measureZoneCenters(
  container: HTMLDivElement,
): Map<string, { readonly x: number; readonly y: number }> {
  const containerRect = container.getBoundingClientRect();
  const centers = new Map<string, { readonly x: number; readonly y: number }>();
  const nodes = container.querySelectorAll<HTMLElement>("[data-zone-name]");
  for (const el of nodes) {
    const name = el.dataset.zoneName;
    if (!name) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    centers.set(name, {
      x: rect.left - containerRect.left + rect.width / 2,
      y: rect.top - containerRect.top + rect.height / 2,
    });
  }
  return centers;
}

export function CardFlightLayer({
  engineState,
  containerRef,
}: CardFlightLayerProps): React.JSX.Element | null {
  const prevSnapshotRef = useRef<ReadonlyMap<string, ZoneCardSnapshot>>(new Map());
  const prevCentersRef = useRef<Map<string, { readonly x: number; readonly y: number }>>(new Map());
  const [flights, setFlights] = useState<readonly ActiveFlight[]>([]);
  const seqRef = useRef(0);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Build table-visibility-filtered card map so hidden cards fly face-down
    const visibleZones: Record<string, readonly Card[]> = {};
    for (const name of Object.keys(engineState.zones)) {
      visibleZones[name] = getTableZone(engineState, name).cards;
    }

    const nextSnapshot = snapshotCardLocations(visibleZones);
    const nextCenters = measureZoneCenters(container);

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (!reducedMotion && prevSnapshotRef.current.size > 0) {
      const transitions = diffCardTransitions(prevSnapshotRef.current, nextSnapshot);
      const moved = transitions.filter((t) => t.kind === "moved").slice(0, MAX_CONCURRENT_FLIGHTS);

      if (moved.length > 0) {
        const nextFlights: ActiveFlight[] = [];
        for (let i = 0; i < moved.length; i++) {
          const tr = moved[i]!;
          if (!tr.fromZone) continue;
          const from = prevCentersRef.current.get(tr.fromZone) ?? nextCenters.get(tr.fromZone);
          const to = nextCenters.get(tr.toZone);
          if (!from || !to) continue;
          const dist = Math.hypot(to.x - from.x, to.y - from.y);
          if (dist < 24) continue;

          seqRef.current += 1;
          nextFlights.push({
            id: `${tr.cardId}-${seqRef.current}`,
            card: tr.card,
            fromX: from.x,
            fromY: from.y,
            toX: to.x,
            toY: to.y,
            delayMs: i * 45,
          });
        }

        if (nextFlights.length > 0) {
          setFlights((prev) => [...prev.slice(-8), ...nextFlights]);
        }
      }
    }

    prevSnapshotRef.current = nextSnapshot;
    prevCentersRef.current = nextCenters;
  }, [engineState, containerRef]);

  // Auto-prune completed flights
  useEffect(() => {
    if (flights.length === 0) return;
    const maxDelay = Math.max(...flights.map((f) => f.delayMs));
    const timer = setTimeout(
      () => {
        setFlights([]);
      },
      FLIGHT_DURATION_MS + maxDelay + 80,
    );
    return () => clearTimeout(timer);
  }, [flights]);

  if (flights.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "hidden",
        zIndex: 45,
      }}
    >
      {flights.map((flight) => {
        const dx = flight.toX - flight.fromX;
        const dy = flight.toY - flight.fromY;
        return (
          <div
            key={flight.id}
            className="card-flight-arc"
            style={
              {
                position: "absolute",
                left: flight.fromX - 33,
                top: flight.fromY - 47,
                "--flight-dx": `${dx.toFixed(1)}px`,
                "--flight-dy": `${dy.toFixed(1)}px`,
                animationDuration: `${FLIGHT_DURATION_MS}ms`,
                animationDelay: `${flight.delayMs}ms`,
              } as React.CSSProperties
            }
          >
            <TableCard3D card={flight.card} size="md" />
          </div>
        );
      })}
    </div>
  );
}
