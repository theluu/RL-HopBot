/** Port of HopBotEnv._obs: what the agent sees (must match Python exactly; see nn.test.ts). */
import { Game, TILE, fdiv } from "./engine";
import { BRICK, COIN, FLAG, LAVA, SOLID, SPIKE, SPIKE_DOWN, SPRING } from "./levels";

export const CELL = TILE / 2;
export const ROWS = 24, COLS = 40, CHANNELS = 7, BEHIND = 8, ABOVE = 12;
const PAD = 48;
const RUN_MAX = 40, MAX_FALL = 96;
const ENEMY = 14 * 16;
export const CHANNEL_NAMES = ["Đất, tường", "Gai, lửa", "Quái", "Sàn di chuyển", "Xu", "Lò xo", "Cờ"];
export const VEC_NAMES = ["Tốc độ ngang", "Tốc độ dọc", "Đang đứng", "Thời gian còn", "Vị trí ngang trong ô", "Vị trí dọc trong ô"];

const WALL = -1;
function channelsOf(code: number): number[] {
  if (code === WALL || code === SOLID || code === BRICK) return [0];
  if (code === SPRING) return [0, 5];
  if (code === SPIKE || code === SPIKE_DOWN || code === LAVA) return [1];
  if (code === COIN) return [4];
  if (code === FLAG) return [6];
  return [];
}

export interface Observation {
  grid: Float32Array; // [7][24][40]
  vec: Float32Array; // 6
  x0: number; // window origin in cells (for drawing it over the game)
  y0: number;
}

export function observe(g: Game, steps: number, timeLimit: number): Observation {
  const grid = new Float32Array(CHANNELS * ROWS * COLS);
  const cx = fdiv(g.x + fdiv(g.W, 2), CELL), cy = fdiv(g.y + fdiv(g.H, 2), CELL);
  const x0 = cx - BEHIND, y0 = cy - ABOVE;
  const hc = g.nrows * 2, wc = g.ncols * 2;
  for (let r = 0; r < ROWS; r++) {
    const py = Math.min(Math.max(y0 + r, -PAD), hc + PAD - 1);
    for (let c = 0; c < COLS; c++) {
      const px = Math.min(Math.max(x0 + c, -PAD), wc + PAD - 1);
      let code = 0;
      if (px < 0 || px >= wc) code = WALL;
      else if (py >= 0 && py < hc) code = g.rows[py >> 1][px >> 1];
      for (const ch of channelsOf(code)) grid[(ch * ROWS + r) * COLS + c] = 1;
    }
  }
  const mark = (ch: number, x: number, y: number, w: number, h: number) => {
    const c0 = Math.max(0, fdiv(x, CELL) - x0), c1 = Math.min(COLS, fdiv(x + w - 1, CELL) - x0 + 1);
    const r0 = Math.max(0, fdiv(y, CELL) - y0), r1 = Math.min(ROWS, fdiv(y + h - 1, CELL) - y0 + 1);
    for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) grid[(ch * ROWS + r) * COLS + c] = 1;
  };
  for (const e of g.enemies) if (e.alive) mark(2, e.x, e.y, ENEMY, ENEMY);
  for (const p of g.platforms) mark(3, p.x, p.y, p.w, CELL);
  const mod = (a: number, b: number) => ((a % b) + b) % b;
  const clip = (v: number) => Math.min(1, Math.max(-1, v));
  const vec = Float32Array.from([g.vx / RUN_MAX, g.vy / MAX_FALL, g.onGround ? 1 : 0, 1 - steps / timeLimit, mod(g.x, TILE) / TILE, mod(g.y, TILE) / TILE].map(clip));
  return { grid, vec, x0, y0 };
}
