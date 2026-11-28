/** Draws a Game on a 256x240 canvas, matching hopbot/render.py (same sprites and palettes). */
import { ENEMY_W, Game, SUB, TILE } from "./engine";
import { BRICK, COIN, FLAG, LAVA, SOLID, SPIKE, SPIKE_DOWN, SPRING } from "./levels";

export const VIEW_W = 256, VIEW_H = 240;
const T = 16;
type RGB = [number, number, number];
const PALETTES: Record<number, { sky: RGB; top: RGB; body: RGB; dark: RGB; brick: RGB; mortar: RGB }> = {
  1: { sky: [191, 233, 217], top: [94, 168, 72], body: [176, 122, 74], dark: [132, 86, 52], brick: [214, 132, 76], mortar: [150, 84, 46] },
  2: { sky: [29, 35, 51], top: [110, 128, 156], body: [70, 82, 104], dark: [48, 56, 74], brick: [98, 112, 140], mortar: [56, 64, 84] },
  3: { sky: [42, 21, 48], top: [120, 104, 112], body: [88, 74, 84], dark: [60, 50, 58], brick: [140, 64, 64], mortar: [80, 36, 40] },
};
const ROBOT = [".....kk.....", "......k.....", "..kkkkkkkk..", ".kttttttttk.", ".kttwwwwwwk.", ".kttwkwkwwk.", ".kttwwwwwwk.",
  ".kttttttttk.", "..kkkkkkkk..", "..kttttttk..", "..kttyyttk..", "..kkkkkkkk..", "..kk....kk..", ".kkk....kkk."];
const BLOB = ["....pppppp....", "..pppppppppp..", ".pppppppppppp.", ".ppwwppppwwpp.", "pppwkppppwkppp", "pppwkppppwkppp", "pppppppppppppp",
  "pppppkkkkppppp", "pppppppppppppp", ".pppppppppppp.", ".pppppppppppp.", "..pppppppppp..", "..pp..pp..pp..", "..k...k...k..."];
const COLORS: Record<string, RGB> = { k: [24, 24, 32], t: [40, 190, 190], w: [236, 246, 250], y: [250, 210, 60], p: [156, 82, 200] };
const GHOST: Record<string, RGB> = { k: [24, 24, 32], t: [250, 210, 60], w: [255, 255, 255], y: [217, 71, 43], p: [0, 0, 0] };

type Px = (x: number, y: number) => RGB | null;

function makeCanvas(w: number, h: number, px: Px): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = px(x, y);
      if (!v) continue;
      const i = (y * w + x) * 4;
      [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]] = [...v, 255];
    }
  ctx.putImageData(img, 0, 0);
  return c;
}

const sprite = (rows: string[], colors: Record<string, RGB>, flip = false) =>
  makeCanvas(rows[0].length, rows.length, (x, y) => colors[rows[y][flip ? rows[0].length - 1 - x : x]] ?? null);

function tiles(world: number) {
  const p = PALETTES[world];
  const ground = (top: boolean): Px => (x, y) => (top && y < 4 ? p.top : (y % 5 === 0 && x % 7 === 0) || (y % 5 === 2 && x % 7 === 3) ? p.dark : p.body);
  const silver: RGB = [200, 204, 214];
  const spike: Px = (x, y) => {
    if (y >= T - 2) return [120, 124, 136];
    const half = Math.floor((y + 1) / 2);
    const h = Math.min(half, 4);
    if (y > 1 && x >= 8 - h && x < 8 + h) return silver;
    if (y > 8 && (x < Math.max(0, half - 4) || x >= T - Math.max(0, half - 4))) return silver;
    return null;
  };
  const coin: Px = (x, y) => {
    const r = (y - 7.5) ** 2 / 36 + (x - 7.5) ** 2 / 16;
    return r <= 0.35 ? [255, 236, 140] : r <= 1 ? [250, 200, 40] : null;
  };
  return {
    groundTop: makeCanvas(T, T, ground(true)),
    ground: makeCanvas(T, T, ground(false)),
    brick: makeCanvas(T, T, (x, y) => ((y >= 7 && y < 9) || y === 15 || (y < 8 && x === 7) || (y >= 8 && x === 15) ? p.mortar : p.brick)),
    spike: makeCanvas(T, T, spike),
    spikeDown: makeCanvas(T, T, (x, y) => spike(x, T - 1 - y)),
    coin: makeCanvas(T, T, coin),
    lava: makeCanvas(T, T, (x, y) => (Math.trunc(Math.sin(x / 2.5) * 2 + 3) > y ? [255, 170, 40] : [232, 92, 28])),
    spring: makeCanvas(T, T, (x, y) => (y < 4 ? [220, 50, 60] : y >= 14 ? [90, 90, 100] : (y - 4) % 3 === 0 && x >= 3 && x < 13 ? [180, 180, 190] : (y - 5) % 3 === 0 && x >= 4 && x < 12 ? [120, 120, 130] : null)),
    pole: makeCanvas(T, T, (x) => (x === 7 || x === 8 ? [230, 230, 230] : null)),
  };
}

let cache: { world: number; t: ReturnType<typeof tiles> } | null = null;
let robots: HTMLCanvasElement[] | null = null;

export function cameraFor(g: Game): number {
  const levelPx = g.ncols * T;
  return Math.min(Math.max(Math.floor(g.x / SUB) - 96, 0), Math.max(0, levelPx - VIEW_W));
}

/** Draw the level and player; optionally a ghost (another Game on the same level) drawn see-through. */
export function draw(ctx: CanvasRenderingContext2D, g: Game, ghost?: Game | null) {
  const world = g.level.world;
  if (cache?.world !== world) cache = { world, t: tiles(world) };
  robots ??= [sprite(ROBOT, COLORS), sprite(ROBOT, COLORS, true), sprite(ROBOT, GHOST), sprite(ROBOT, GHOST, true)];
  const t = cache.t;
  const [r, gr, b] = PALETTES[world].sky;
  ctx.fillStyle = `rgb(${r},${gr},${b})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cam = cameraFor(g);
  const first = Math.floor(cam / T);
  const off = cam - first * T;
  for (let ty = 0; ty < g.nrows; ty++)
    for (let i = 0; i <= VIEW_W / T; i++) {
      const tx = first + i;
      if (tx >= g.ncols) break;
      const code = g.rows[ty][tx];
      const above = ty > 0 ? g.rows[ty - 1][tx] : 0;
      const img = code === SOLID ? (above === SOLID || above === BRICK ? t.ground : t.groundTop)
        : code === BRICK ? t.brick : code === SPIKE ? t.spike : code === SPIKE_DOWN ? t.spikeDown : code === COIN ? t.coin
        : code === LAVA ? t.lava : code === SPRING ? t.spring : code === FLAG ? t.pole : null;
      if (img) ctx.drawImage(img, i * T - off, ty * T);
    }
  const fx = g.flagX / TILE;
  const top = g.rows.findIndex((row) => row[fx] === FLAG);
  ctx.fillStyle = "rgb(230,60,80)";
  ctx.fillRect(fx * T + 9 - cam, top * T, 10, 8);
  for (const p of g.platforms) {
    ctx.fillStyle = "rgb(150,100,56)";
    ctx.fillRect(Math.floor(p.x / SUB) - cam, p.y / SUB, p.w / SUB, 6);
    ctx.fillStyle = "rgb(196,148,92)";
    ctx.fillRect(Math.floor(p.x / SUB) - cam, p.y / SUB, p.w / SUB, 2);
  }
  const blob = (blobSprite ??= sprite(BLOB, COLORS));
  for (const e of g.enemies) if (e.alive) ctx.drawImage(blob, Math.floor(e.x / SUB) - cam, Math.floor(e.y / SUB), ENEMY_W / SUB, ENEMY_W / SUB);
  if (ghost) {
    ctx.globalAlpha = 0.45;
    ctx.drawImage(robots[ghost.vx >= 0 ? 2 : 3], Math.floor(ghost.x / SUB) - cam, Math.floor(ghost.y / SUB));
    ctx.globalAlpha = 1;
  }
  if (!g.dead || g.frame % 8 < 4) ctx.drawImage(robots[g.vx >= 0 ? 0 : 1], Math.floor(g.x / SUB) - cam, Math.floor(g.y / SUB));
}

let blobSprite: HTMLCanvasElement | undefined;
