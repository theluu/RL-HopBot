/** ASCII level files -> Level objects (port of hopbot/levels.py). */
export const [EMPTY, SOLID, SPIKE, COIN, FLAG, LAVA, SPRING, BRICK, SPIKE_DOWN] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
export const SOLIDS = new Set([SOLID, SPRING, BRICK]);
export const HAZARDS = new Set([SPIKE, SPIKE_DOWN, LAVA]);
const CHARS: Record<string, number> = { ".": EMPTY, " ": EMPTY, "#": SOLID, B: BRICK, "^": SPIKE, v: SPIKE_DOWN, o: COIN, F: FLAG, "~": LAVA, s: SPRING };

export interface Level {
  id: string;
  name: string;
  grid: number[][];
  start: [number, number];
  enemies: [number, number][];
  platforms: [number, number, number][];
  timeLimit: number;
  world: number;
  stage: number;
}

export function parseLevel(text: string, id: string): Level {
  const meta: Record<string, string> = {};
  const rows: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith(";")) {
      const [k, ...rest] = line.slice(1).split(" ");
      meta[k] = rest.join(" ").trim();
    } else if (line.trim() || rows.length) rows.push(line);
  }
  while (rows.length && !rows[rows.length - 1].trim()) rows.pop();
  const w = Math.max(...rows.map((r) => r.length));
  const grid = rows.map(() => new Array<number>(w).fill(EMPTY));
  let start: [number, number] | null = null;
  const enemies: [number, number][] = [];
  const platforms: [number, number, number][] = [];
  rows.forEach((raw, ty) => {
    const row = raw.padEnd(w, ".");
    let tx = 0;
    while (tx < w) {
      const ch = row[tx];
      if (ch === "P") start = [tx, ty];
      else if (ch === "e") enemies.push([tx, ty]);
      else if (ch === "=") {
        let run = tx;
        while (run < w && row[run] === "=") run++;
        platforms.push([tx, ty, run - tx]);
        tx = run;
        continue;
      } else if (ch in CHARS) grid[ty][tx] = CHARS[ch];
      else throw new Error(`level ${id}: unknown tile ${ch}`);
      tx++;
    }
  });
  if (!start) throw new Error(`level ${id}: no start`);
  const [world, stage] = id.split("-").map(Number);
  return { id, name: meta.name ?? id, grid, start, enemies, platforms, timeLimit: Number(meta.time ?? w * 8), world, stage };
}

const FILES = import.meta.glob("../../../levels/*.txt", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
export const LEVEL_IDS = Object.keys(FILES)
  .map((p) => p.split("/").pop()!.replace(".txt", ""))
  .sort();

export function levelText(id: string): string {
  const key = Object.keys(FILES).find((p) => p.endsWith(`/${id}.txt`));
  return key ? FILES[key] : "";
}

export function loadLevel(id: string): Level {
  const key = Object.keys(FILES).find((p) => p.endsWith(`/${id}.txt`));
  if (!key) throw new Error(`no level ${id}`);
  return parseLevel(FILES[key], id);
}
