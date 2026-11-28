import type { EndReason } from "./types";

export type Point = [number, number]; // [minute, value]

export interface Clip {
  minute: number;
  actions: number[];
  level: string;
  reason: EndReason;
  progress: number;
}

export interface Journey {
  minutes: number;
  greedy: Point[];
  levels: Record<string, Point[]>;
  unlock: Record<string, number>;
  clips: Clip[];
}

export async function fetchJourney(): Promise<Journey | null> {
  try {
    const res = await fetch("static-data/journey.json");
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

const f = (n: number) => String(Math.round(n * 10) / 10);

/** SVG path for points in a w×h box; x from 0..xMax minutes, y from 0..yMax. */
export function linePath(points: Point[], xMax: number, yMax: number, w: number, h: number, steps = false): string {
  if (!points.length) return "";
  const x = (m: number) => f((m / xMax) * w);
  const y = (v: number) => f(h - (v / yMax) * h);
  let d = `M${x(points[0][0])},${y(points[0][1])}`;
  for (const [m, v] of points.slice(1)) d += steps ? `H${x(m)}V${y(v)}` : `L${x(m)},${y(v)}`;
  return d;
}

export function nearest(points: Point[], minute: number): Point | undefined {
  let best: Point | undefined;
  for (const p of points) if (!best || Math.abs(p[0] - minute) < Math.abs(best[0] - minute)) best = p;
  return best;
}

const REASON: Record<EndReason, string> = { flag: "qua màn", dead: "hỏng", stalled: "đứng yên", time: "hết giờ", stopped: "dừng" };

export function clipCaption(c: Clip): string {
  if (c.reason === "flag") return `Phút ${c.minute}: qua màn`;
  return `Phút ${c.minute}: ${REASON[c.reason]} ở ${Math.round(c.progress * 100)}% quãng đường`;
}
