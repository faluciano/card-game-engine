// ─── Card Fan 3D ───────────────────────────────────────────────────
// Interactive, touch-first 3D arched card hand for phone screens.
// Supports:
//  - Ergonomic arched fan geometry (readable even with 13 cards in Hearts)
//  - Neighbor parting & 3D tilt on focus/selection
//  - Drag / flick upward to immediately play a playable card onto the table
//  - Second-tap quick-play on an already-selected playable card
//  - Haptic micro-feedback & shake on unplayable taps

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Card, CardInstanceId } from "@card-engine/shared";
import {
  DEFAULT_HAND_CARD_HEIGHT,
  DEFAULT_HAND_CARD_WIDTH,
  computeFanLayout,
  dragPlayProgress,
  isDragToPlayTriggered,
  isPastDragSlop,
} from "../lib/card-fan.js";
import { CardMini } from "./CardMini.js";

interface CardFan3DProps {
  readonly cards: readonly (Card | null)[];
  readonly zoneName: string;
  readonly selectedCardId?: CardInstanceId;
  readonly onCardSelect?: (cardId: CardInstanceId, zoneName: string) => void;
  /** Called when a playable card is flicked/dragged upward or quick-played. */
  readonly onQuickPlay?: (cardId: CardInstanceId, zoneName: string) => void;
  /** Playable card IDs (undefined = no filtering; all cards selectable). */
  readonly playableCardIds?: ReadonlySet<string>;
}

interface DragState {
  readonly cardId: CardInstanceId;
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
  readonly dx: number;
  readonly dy: number;
  readonly lastY: number;
  readonly lastTime: number;
  readonly velocityY: number;
  readonly moved: boolean;
}

const fanOuterStyle: CSSProperties = {
  position: "relative",
  width: "100%",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "flex-end",
  paddingTop: 26,
  paddingBottom: 8,
  minHeight: DEFAULT_HAND_CARD_HEIGHT + 52,
  touchAction: "none",
};

const dropHaloBaseStyle: CSSProperties = {
  position: "absolute",
  top: 0,
  left: "50%",
  transform: "translateX(-50%)",
  padding: "5px 14px",
  borderRadius: "var(--radius-pill)",
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: 0.8,
  textTransform: "uppercase",
  pointerEvents: "none",
  transition: "opacity 0.14s ease-out, transform 0.14s ease-out, background-color 0.14s ease-out",
  whiteSpace: "nowrap",
  zIndex: 60,
};

const fanTrackStyle: CSSProperties = {
  position: "relative",
  height: DEFAULT_HAND_CARD_HEIGHT + 24,
  width: "100%",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

export function CardFan3D({
  cards,
  zoneName,
  selectedCardId,
  onCardSelect,
  onQuickPlay,
  playableCardIds,
}: CardFan3DProps): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(340);
  const [drag, setDrag] = useState<DragState | null>(null);
  // Where the current press started, read synchronously by handlePointerMove
  // to decide when to take pointer capture (state updates are async).
  const pressRef = useRef<{
    readonly pointerId: number;
    readonly startX: number;
    readonly startY: number;
  } | null>(null);
  const [launchingId, setLaunchingId] = useState<CardInstanceId | null>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());

  // Measure available fan width responsively
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = (): void => {
      const nextWidth = el.clientWidth;
      if (nextWidth > 0) setContainerWidth(nextWidth);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Track newly arrived card IDs so only new draws play the deal-in flip
  const newlyDealtIds = useMemo(() => {
    const fresh = new Set<string>();
    for (const c of cards) {
      if (c && !seenIdsRef.current.has(c.id)) {
        fresh.add(c.id);
      }
    }
    return fresh;
  }, [cards]);

  useEffect(() => {
    for (const c of cards) {
      if (c) seenIdsRef.current.add(c.id);
    }
    // Clear launch marker once card leaves the hand
    if (launchingId && !cards.some((c) => c?.id === launchingId)) {
      setLaunchingId(null);
    }
  }, [cards, launchingId]);

  const layout = useMemo(
    () => computeFanLayout(cards.length, containerWidth, DEFAULT_HAND_CARD_WIDTH),
    [cards.length, containerWidth],
  );

  const focusedIndex = useMemo(() => {
    if (drag) return cards.findIndex((c) => c?.id === drag.cardId);
    if (selectedCardId) return cards.findIndex((c) => c?.id === selectedCardId);
    return hoveredIndex;
  }, [drag, selectedCardId, hoveredIndex, cards]);

  const canDragPlayCard = useCallback(
    (card: Card | null): boolean => {
      if (!card || !onQuickPlay) return false;
      if (playableCardIds !== undefined) return playableCardIds.has(card.id);
      return true;
    },
    [onQuickPlay, playableCardIds],
  );

  const commitQuickPlay = useCallback(
    (cardId: CardInstanceId) => {
      if (!onQuickPlay) return;
      navigator.vibrate?.(18);
      setLaunchingId(cardId);
      onQuickPlay(cardId, zoneName);
    },
    [onQuickPlay, zoneName],
  );

  const handlePointerDown = useCallback(
    (card: Card | null, e: React.PointerEvent<HTMLDivElement>) => {
      if (!card || !canDragPlayCard(card)) return;
      if (e.button !== 0 && e.pointerType === "mouse") return;
      // No pointer capture yet: while a pointer is captured, the browser sends
      // the following click to the capturing wrapper instead of the card, so a
      // mouse tap on a playable card would never select it. Capture starts in
      // handlePointerMove once the press becomes a drag.
      pressRef.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY };
      setDrag({
        cardId: card.id,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        dx: 0,
        dy: 0,
        lastY: e.clientY,
        lastTime: performance.now(),
        velocityY: 0,
        moved: false,
      });
    },
    [canDragPlayCard],
  );

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    const { pointerId, clientX, clientY } = e;
    setDrag((prev) => {
      if (!prev || prev.pointerId !== pointerId) return prev;
      const now = performance.now();
      const dt = Math.max(now - prev.lastTime, 1);
      const velocityY = (clientY - prev.lastY) / dt;
      const dx = clientX - prev.startX;
      const dy = clientY - prev.startY;
      const moved = prev.moved || isPastDragSlop(dx, dy);
      return {
        ...prev,
        dx,
        dy,
        lastY: clientY,
        lastTime: now,
        velocityY,
        moved,
      };
    });
    // Keep receiving moves once the press is a drag, even off the card.
    const press = pressRef.current;
    if (
      press?.pointerId === pointerId &&
      isPastDragSlop(clientX - press.startX, clientY - press.startY) &&
      !target.hasPointerCapture?.(pointerId)
    ) {
      target.setPointerCapture?.(pointerId);
    }
  }, []);

  const handlePointerEnd = useCallback(
    (card: Card | null, e: React.PointerEvent<HTMLDivElement>) => {
      if (pressRef.current?.pointerId === e.pointerId) pressRef.current = null;
      setDrag((prev) => {
        if (!prev || prev.pointerId !== e.pointerId) return prev;
        if (card && prev.moved && isDragToPlayTriggered(prev.dy, prev.velocityY)) {
          queueMicrotask(() => commitQuickPlay(card.id));
        }
        return null;
      });
    },
    [commitQuickPlay],
  );

  const handleCardSelect = useCallback(
    (cardId: CardInstanceId) => {
      // Suppress synthetic click right after a drag movement
      if (drag?.moved) return;
      // Second tap on an already-selected playable card quick-plays it
      if (selectedCardId === cardId && onQuickPlay) {
        const isPlayable = playableCardIds === undefined || playableCardIds.has(cardId);
        if (isPlayable) {
          commitQuickPlay(cardId);
          return;
        }
      }
      onCardSelect?.(cardId, zoneName);
    },
    [
      drag?.moved,
      selectedCardId,
      onQuickPlay,
      playableCardIds,
      commitQuickPlay,
      onCardSelect,
      zoneName,
    ],
  );

  const progress = drag ? dragPlayProgress(drag.dy) : 0;
  const readyToDrop = progress >= 1;

  return (
    <div ref={containerRef} style={fanOuterStyle}>
      {/* Drop zone halo visible while dragging a playable card upward */}
      {onQuickPlay && (
        <div
          aria-hidden="true"
          style={{
            ...dropHaloBaseStyle,
            opacity: drag && drag.dy < -12 ? Math.min(1, 0.35 + progress * 0.65) : 0,
            transform: `translateX(-50%) scale(${readyToDrop ? 1.08 : 0.96 + progress * 0.08})`,
            backgroundColor: readyToDrop ? "rgba(40, 167, 69, 0.92)" : "rgba(231, 194, 106, 0.22)",
            color: readyToDrop ? "#ffffff" : "var(--color-gold)",
            border: readyToDrop
              ? "1px solid rgba(255,255,255,0.5)"
              : "1px solid rgba(231, 194, 106, 0.55)",
            boxShadow: readyToDrop ? "0 0 18px rgba(40, 167, 69, 0.55)" : "none",
          }}
        >
          {readyToDrop ? "Release to Play ↑" : "Swipe up to Play ↑"}
        </div>
      )}

      <div style={fanTrackStyle}>
        {cards.map((card, index) => {
          const slot = layout.cards[index];
          if (!slot) return null;

          const cardId = card?.id;
          const isSelected = cardId !== undefined && cardId === selectedCardId;
          const isDragging = cardId !== undefined && drag?.cardId === cardId && drag.moved;
          const isLaunching = cardId !== undefined && launchingId === cardId;
          const isPlayable = card && playableCardIds ? playableCardIds.has(card.id) : undefined;

          // Gently part neighboring cards around the focused / selected card
          let neighborPush = 0;
          if (focusedIndex !== null && focusedIndex >= 0 && focusedIndex !== index) {
            const distance = index - focusedIndex;
            if (Math.abs(distance) <= 2) {
              neighborPush = Math.sign(distance) * (Math.abs(distance) === 1 ? 14 : 6);
            }
          }

          // Playable cards gently perk up; unplayable cards tuck slightly lower
          const playabilityOffset = isPlayable === true ? -6 : isPlayable === false ? 8 : 0;

          const tx = slot.x + neighborPush + (isDragging ? drag.dx * 0.65 : 0);
          const ty = isDragging
            ? slot.y - 26 + Math.min(20, drag.dy)
            : isSelected
              ? slot.y - 24
              : hoveredIndex === index
                ? slot.y - 12
                : slot.y + playabilityOffset;

          const rotZ = isDragging
            ? Math.max(-18, Math.min(18, drag.dx * 0.12))
            : isSelected
              ? 0
              : slot.rotateDeg;

          const scale = isDragging ? 1.12 : isSelected ? 1.1 : hoveredIndex === index ? 1.04 : 1;
          const zIndex = isDragging
            ? 80
            : isSelected
              ? 50
              : hoveredIndex === index
                ? 40
                : slot.zIndex;

          // Dynamic 3D tilt while dragging or selected
          const tiltX = isDragging
            ? Math.max(-22, Math.min(22, -drag.dy * 0.16))
            : isSelected
              ? 6
              : 0;
          const tiltY = isDragging ? Math.max(-20, Math.min(20, drag.dx * 0.14)) : 0;

          const wrapperStyle: CSSProperties = {
            position: "absolute",
            left: "50%",
            top: "50%",
            marginLeft: -DEFAULT_HAND_CARD_WIDTH / 2,
            marginTop: -DEFAULT_HAND_CARD_HEIGHT / 2,
            zIndex,
            transform: `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${rotZ.toFixed(1)}deg) scale(${scale})`,
            transition: isDragging
              ? "none"
              : "transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), z-index 0s",
            willChange: "transform",
          };

          const isFresh = cardId !== undefined && newlyDealtIds.has(cardId);

          return (
            <div
              key={cardId ?? `hidden-${zoneName}-${index}`}
              className={isLaunching ? "card-launch" : undefined}
              style={wrapperStyle}
              onPointerDown={(e) => handlePointerDown(card, e)}
              onPointerMove={handlePointerMove}
              onPointerUp={(e) => handlePointerEnd(card, e)}
              onPointerCancel={(e) => handlePointerEnd(card, e)}
              onPointerEnter={() => setHoveredIndex(index)}
              onPointerLeave={() => setHoveredIndex((prev) => (prev === index ? null : prev))}
            >
              <CardMini
                card={card}
                size="lg"
                selected={isSelected}
                playable={isPlayable}
                onSelect={onCardSelect ? handleCardSelect : undefined}
                animateDeal={isFresh}
                dealDelayMs={isFresh ? Math.min(index * 45, 280) : 0}
                tiltX={tiltX}
                tiltY={tiltY}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
