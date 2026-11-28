import { ACTION_BUTTONS } from "./actions";
import { Game } from "./engine";
import type { Level } from "./levels";

export const FPS = 60;

export function formatTime(frames: number): string {
  return `${(frames / FPS).toFixed(1).replace(".", ",")} s`;
}

export function raceResult(playerFrames: number, aiFrames: number): string {
  const diff = Math.abs(playerFrames - aiFrames);
  if (diff < 6) return "Hoà với AI!";
  const gap = formatTime(diff);
  return playerFrames < aiFrames ? `Bạn nhanh hơn AI ${gap}!` : `AI nhanh hơn bạn ${gap}`;
}

/** Replays the AI's actions (each held 4 frames) and returns the frame it reaches the flag. */
export function aiFinishFrame(level: Level, actions: number[]): number {
  const g = new Game(level);
  for (const a of actions) {
    g.step(ACTION_BUTTONS[a]);
    if (g.done) break;
  }
  return g.frame;
}

interface Storage {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export function bestTimes(storage: Storage) {
  const key = (id: string) => `hopbot-best-${id}`;
  return {
    get(id: string): number | null {
      const v = storage.getItem(key(id));
      return v === null ? null : Number(v);
    },
    /** Saves the time if it beats the record; returns true for a new record. */
    offer(id: string, frames: number): boolean {
      const cur = this.get(id);
      if (cur !== null && cur <= frames) return false;
      storage.setItem(key(id), String(frames));
      return true;
    },
  };
}
