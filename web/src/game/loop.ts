import type { Game } from "./engine";
import type { Fx } from "./fx";
import { createRenderer } from "./render";

export const STEP_MS = 1000 / 60;

export interface Scene {
  game: Game;
  fx: Fx;
  ghost?: Game | null;
}

/** Runs tick() at a fixed 60 Hz (at most 5 catch-up ticks per screen refresh) and redraws every refresh. */
export function startLoop(canvas: HTMLCanvasElement, tick: () => void, scene: () => Scene): () => void {
  const r = createRenderer(canvas);
  let raf = 0;
  let last = performance.now();
  let acc = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    acc = Math.min(acc + now - last, STEP_MS * 5);
    last = now;
    while (acc >= STEP_MS) {
      acc -= STEP_MS;
      tick();
    }
    const s = scene();
    r.draw(s.game, s.fx, { ghost: s.ghost });
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}

export const reducedMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
