// ─── Table Felt Canvas ─────────────────────────────────────────────
// Full-bleed hardware-accelerated Canvas backdrop behind the 3D card table:
//  - Procedural micro-weave felt grain cached once offscreen
//  - Warm overhead table lamp + dynamic spotlight smoothly tracking the
//    active player's seat
//  - Subtle drifting golden dust motes
//  - 3D-projected tumbling celebration confetti on round / game victories
// Respects `prefers-reduced-motion` by drawing a single static lit frame.

import type React from "react";
import { useEffect, useRef } from "react";
import type { SpotlightPoint, TableTheme } from "@card-engine/host-core";

interface TableFeltCanvasProps {
  readonly theme: TableTheme;
  readonly spotlight: SpotlightPoint;
  readonly celebrating: boolean;
}

interface DustMote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vRot: number;
  tilt: number;
  vTilt: number;
  color: string;
}

const CONFETTI_COLORS = ["#e7c26a", "#f5de9b", "#4caf50", "#ff6b6b", "#9b72ff", "#ffffff"];

function createFeltNoisePattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const tile = document.createElement("canvas");
  tile.width = 96;
  tile.height = 96;
  const tctx = tile.getContext("2d");
  if (!tctx) return null;

  // Fine woven fiber texture (deterministic pseudo-random so no flicker)
  let seed = 1337;
  const next = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let y = 0; y < 96; y += 2) {
    for (let x = 0; x < 96; x += 2) {
      const v = next();
      if (v > 0.65) {
        tctx.fillStyle = `rgba(255, 255, 255, ${(v - 0.65) * 0.085})`;
        tctx.fillRect(x, y, 2, 1);
      } else if (v < 0.32) {
        tctx.fillStyle = `rgba(0, 0, 0, ${(0.32 - v) * 0.14})`;
        tctx.fillRect(x, y, 1, 2);
      }
    }
  }
  return ctx.createPattern(tile, "repeat");
}

function createMotes(count: number): DustMote[] {
  const motes: DustMote[] = [];
  for (let i = 0; i < count; i++) {
    motes.push({
      x: (i * 0.173 + 0.07) % 1,
      y: (i * 0.291 + 0.11) % 1,
      r: 0.9 + (i % 3) * 0.55,
      vx: (i % 2 === 0 ? 1 : -1) * (0.00004 + (i % 5) * 0.000012),
      vy: -0.00004 - (i % 4) * 0.000015,
      alpha: 0.12 + (i % 4) * 0.05,
    });
  }
  return motes;
}

function spawnConfettiBurst(width: number, height: number): ConfettiPiece[] {
  const pieces: ConfettiPiece[] = [];
  for (let i = 0; i < 64; i++) {
    const angle = -Math.PI * 0.85 + (i / 64) * Math.PI * 0.7;
    const speed = 3.2 + (i % 7) * 1.1;
    pieces.push({
      x: width * (0.2 + ((i * 0.618) % 0.6)),
      y: height * 0.15 + (i % 5) * 10,
      vx: Math.cos(angle) * speed * 0.7,
      vy: Math.sin(angle) * speed - 1.5,
      w: 7 + (i % 4) * 2,
      h: 11 + (i % 3) * 3,
      rot: i * 0.4,
      vRot: (i % 2 === 0 ? 1 : -1) * (0.05 + (i % 4) * 0.02),
      tilt: i * 0.7,
      vTilt: 0.08 + (i % 3) * 0.03,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length]!,
    });
  }
  return pieces;
}

export function TableFeltCanvas({
  theme,
  spotlight,
  celebrating,
}: TableFeltCanvasProps): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const targetRef = useRef<SpotlightPoint>(spotlight);
  const currentRef = useRef<SpotlightPoint>(spotlight);
  const confettiRef = useRef<ConfettiPiece[]>([]);
  const wasCelebratingRef = useRef(false);

  targetRef.current = spotlight;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (celebrating && !wasCelebratingRef.current) {
      confettiRef.current = spawnConfettiBurst(
        canvas.clientWidth || window.innerWidth,
        canvas.clientHeight || window.innerHeight,
      );
    }
    if (!celebrating) {
      confettiRef.current = [];
    }
    wasCelebratingRef.current = celebrating;
  }, [celebrating]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const pattern = createFeltNoisePattern(ctx);
    const motes = createMotes(22);
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let width = 0;
    let height = 0;
    let rafId = 0;

    const resize = (): void => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (): void => {
      if (width <= 0 || height <= 0) return;

      // Smoothly glide spotlight toward active seat
      const cur = currentRef.current;
      const tgt = targetRef.current;
      currentRef.current = {
        x: cur.x + (tgt.x - cur.x) * (reducedMotion ? 1 : 0.065),
        y: cur.y + (tgt.y - cur.y) * (reducedMotion ? 1 : 0.065),
      };

      // Base ambient tabletop room gradient
      const bg = ctx.createRadialGradient(
        width * 0.5,
        height * 0.36,
        width * 0.05,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.78,
      );
      bg.addColorStop(0, theme.surfaceCenter);
      bg.addColorStop(0.54, theme.surfaceMid);
      bg.addColorStop(1, theme.surfaceEdge);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Subtle procedural felt weave
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, width, height);
      }

      // Reactive golden turn spotlight
      const sx = currentRef.current.x * width;
      const sy = currentRef.current.y * height;
      const spotRadius = Math.max(width, height) * 0.36;
      const spot = ctx.createRadialGradient(sx, sy, 12, sx, sy, spotRadius);
      spot.addColorStop(0, theme.spotlightGlow);
      spot.addColorStop(0.55, "rgba(231, 194, 106, 0.04)");
      spot.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, width, height);

      // Edge vignette for theater depth
      const vignette = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.3,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72,
      );
      vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
      vignette.addColorStop(1, "rgba(0, 0, 0, 0.52)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);

      if (!reducedMotion) {
        // Gentle floating dust motes catching overhead light
        for (const m of motes) {
          m.x = (m.x + m.vx + 1) % 1;
          m.y = (m.y + m.vy + 1) % 1;
          ctx.beginPath();
          ctx.arc(m.x * width, m.y * height, m.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(245, 222, 155, ${m.alpha})`;
          ctx.fill();
        }

        // 3D tumbling celebration confetti
        const confetti = confettiRef.current;
        if (confetti.length > 0) {
          for (let i = confetti.length - 1; i >= 0; i--) {
            const p = confetti[i]!;
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.11;
            p.vx *= 0.992;
            p.rot += p.vRot;
            p.tilt += p.vTilt;

            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.scale(1, Math.cos(p.tilt));
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
            ctx.restore();

            if (p.y > height + 40) {
              confetti.splice(i, 1);
            }
          }
        }
      }
    };

    resize();
    if (reducedMotion) {
      drawFrame();
      window.addEventListener("resize", resize);
      return () => window.removeEventListener("resize", resize);
    }

    const tick = (): void => {
      drawFrame();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    window.addEventListener("resize", resize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 0,
      }}
    />
  );
}
