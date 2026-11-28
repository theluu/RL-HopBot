/** Port of hopbot/engine.py. Integer fixed-point physics; must match Python exactly (see engine.test.ts). */
import { FRAME_SKIP, type Buttons } from "./actions";
import { COIN, EMPTY, FLAG, HAZARDS, SOLIDS, SPRING, type Level } from "./levels";

export const SUB = 16;
export const TILE = 16 * SUB;
const WALK_MAX = 24, RUN_MAX = 40, ACCEL = 3, FRICTION = 4, AIR_FRICTION = 1;
const JUMP_V = 78, G_HOLD = 3, G_FALL = 11, MAX_FALL = 96, COYOTE = 5, SPRING_V = 104, STOMP_V = 64;
const STOMP_MARGIN = 8 * SUB, HAZARD_INSET = 3 * SUB;
export const ENEMY_W = 14 * SUB, ENEMY_H = 14 * SUB;
const ENEMY_SPEED = 8, PLATFORM_RANGE = 3 * TILE, PLATFORM_PERIOD = 180;

/** Python's // (floors towards -infinity). */
export const fdiv = (a: number, b: number) => Math.floor(a / b);

export interface Enemy { x: number; y: number; dir: number; alive: boolean }
export interface Platform { x0: number; x: number; y: number; w: number }

function platformAt(p: Platform, frame: number): number {
  const half = PLATFORM_PERIOD / 2;
  const t = frame % PLATFORM_PERIOD;
  const off = t <= half ? t : PLATFORM_PERIOD - t;
  return p.x0 + fdiv(PLATFORM_RANGE * off, half);
}

export class Game {
  static readonly W = 12 * SUB;
  static readonly H = 14 * SUB;
  readonly W = Game.W;
  readonly H = Game.H;
  rows: number[][];
  nrows: number;
  ncols: number;
  flagX: number;
  x: number;
  y: number;
  startX: number;
  vx = 0;
  vy = 0;
  onGround = false;
  coyote = 0;
  boost = false;
  riding: number | null = null;
  dead = false;
  won = false;
  coins = 0;
  frame = 0;
  maxProgress = 0;
  enemies: Enemy[];
  platforms: Platform[];

  constructor(readonly level: Level, shift = 0) {
    this.rows = level.grid.map((r) => [...r]);
    this.nrows = this.rows.length;
    this.ncols = this.rows[0].length;
    let fx = Infinity;
    this.rows.forEach((r) => r.forEach((t, tx) => { if (t === FLAG) fx = Math.min(fx, tx); }));
    this.flagX = fx * TILE;
    const [tx, ty] = level.start;
    this.x = (tx + shift) * TILE + fdiv(TILE - this.W, 2);
    this.y = (ty + 1) * TILE - this.H;
    while (this.overlapsSolid(this.x, this.y) && this.y > 0) this.y -= TILE;
    this.startX = this.x;
    this.enemies = level.enemies.map(([ex, ey]) => ({ x: ex * TILE + fdiv(TILE - ENEMY_W, 2), y: (ey + 1) * TILE - ENEMY_H, dir: -1, alive: true }));
    this.platforms = level.platforms.map(([px, py, w]) => ({ x0: px * TILE, x: px * TILE, y: py * TILE, w: w * TILE }));
  }

  tile(tx: number, ty: number): number {
    if (tx < 0 || tx >= this.ncols) return 1;
    if (ty < 0 || ty >= this.nrows) return EMPTY;
    return this.rows[ty][tx];
  }

  overlapsSolid(x: number, y: number): boolean {
    for (let ty = fdiv(y, TILE); ty <= fdiv(y + this.H - 1, TILE); ty++)
      for (let tx = fdiv(x, TILE); tx <= fdiv(x + this.W - 1, TILE); tx++) if (SOLIDS.has(this.tile(tx, ty))) return true;
    return false;
  }

  get done() {
    return this.dead || this.won;
  }

  get progress() {
    const span = Math.max(1, this.flagX - this.startX);
    return Math.min(1, Math.max(0, (this.x - this.startX) / span));
  }

  /** One agent step: hold the buttons for FRAME_SKIP frames. */
  step(b: Buttons) {
    for (let i = 0; i < FRAME_SKIP; i++) {
      if (this.done) return;
      this.tick(b);
    }
  }

  tick(b: Buttons) {
    if (this.done) return;
    this.frame++;
    let carry = 0;
    this.platforms.forEach((p, i) => {
      const nx = platformAt(p, this.frame);
      if (i === this.riding) carry = nx - p.x;
      p.x = nx;
    });
    const d = (b.right ? 1 : 0) - (b.left ? 1 : 0);
    const top = b.run ? RUN_MAX : WALK_MAX;
    if (d) {
      const target = d * top;
      if (this.vx < target) this.vx = Math.min(this.vx + ACCEL, target);
      else if (this.vx > target) this.vx = Math.max(this.vx - ACCEL, target);
    } else {
      const f = this.onGround ? FRICTION : AIR_FRICTION;
      this.vx = this.vx > 0 ? Math.max(this.vx - f, 0) : Math.min(this.vx + f, 0);
    }
    if (b.jump && this.vy >= 0 && (this.onGround || this.coyote > 0)) {
      this.vy = -JUMP_V;
      this.onGround = false;
      this.coyote = 0;
      this.riding = null;
    }
    if (this.vy < 0 && (b.jump || this.boost)) this.vy += G_HOLD;
    else this.vy += G_FALL;
    if (this.vy >= 0) this.boost = false;
    this.vy = Math.min(this.vy, MAX_FALL);
    this.moveX(this.vx + carry);
    this.moveY();
    if (this.onGround) this.coyote = COYOTE;
    else if (this.coyote > 0) this.coyote--;
    this.touchTiles();
    if (this.y >= this.nrows * TILE) this.dead = true;
    this.updateEnemies();
    const p = this.progress;
    if (p > this.maxProgress) this.maxProgress = p;
  }

  private moveX(dx: number) {
    if (!dx) return;
    this.x += dx;
    const top = fdiv(this.y, TILE), bot = fdiv(this.y + this.H - 1, TILE);
    const hit = (cx: number) => { for (let ty = top; ty <= bot; ty++) if (SOLIDS.has(this.tile(cx, ty))) return true; return false; };
    if (dx > 0) {
      const cx = fdiv(this.x + this.W - 1, TILE);
      if (hit(cx)) { this.x = cx * TILE - this.W; this.vx = 0; }
    } else {
      const cx = fdiv(this.x, TILE);
      if (hit(cx)) { this.x = (cx + 1) * TILE; this.vx = 0; }
    }
  }

  private moveY() {
    const prevBottom = this.y + this.H;
    this.y += this.vy;
    this.onGround = false;
    const left = fdiv(this.x, TILE), right = fdiv(this.x + this.W - 1, TILE);
    if (this.vy > 0) {
      const ry = fdiv(this.y + this.H - 1, TILE);
      const hit: number[] = [];
      for (let tx = left; tx <= right; tx++) hit.push(this.tile(tx, ry));
      if (hit.some((t) => SOLIDS.has(t))) {
        this.y = ry * TILE - this.H;
        this.riding = null;
        if (hit.includes(SPRING)) { this.vy = -SPRING_V; this.boost = true; }
        else { this.vy = 0; this.onGround = true; }
        return;
      }
      for (let i = 0; i < this.platforms.length; i++) {
        const p = this.platforms[i];
        if (prevBottom <= p.y && p.y <= this.y + this.H && this.x + this.W > p.x && this.x < p.x + p.w) {
          this.y = p.y - this.H;
          this.vy = 0;
          this.onGround = true;
          this.riding = i;
          return;
        }
      }
      this.riding = null;
    } else if (this.vy < 0) {
      const ry = fdiv(this.y, TILE);
      for (let tx = left; tx <= right; tx++)
        if (SOLIDS.has(this.tile(tx, ry))) { this.y = (ry + 1) * TILE; this.vy = 0; this.boost = false; break; }
    }
  }

  private touchTiles() {
    const x0 = this.x + HAZARD_INSET, y0 = this.y + HAZARD_INSET;
    const x1 = this.x + this.W - 1 - HAZARD_INSET, y1 = this.y + this.H - 1 - HAZARD_INSET;
    for (let ty = fdiv(this.y, TILE); ty <= fdiv(this.y + this.H - 1, TILE); ty++) {
      if (ty < 0 || ty >= this.nrows) continue;
      const row = this.rows[ty];
      for (let tx = fdiv(this.x, TILE); tx <= fdiv(this.x + this.W - 1, TILE); tx++) {
        if (tx < 0 || tx >= this.ncols) continue;
        const t = row[tx];
        if (t === EMPTY) continue;
        if (t === COIN) { row[tx] = EMPTY; this.coins++; }
        else if (t === FLAG) this.won = true;
        else if (HAZARDS.has(t) && x1 >= tx * TILE && x0 < (tx + 1) * TILE && y1 >= ty * TILE && y0 < (ty + 1) * TILE) {
          this.dead = true;
          return;
        }
      }
    }
  }

  private updateEnemies() {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const nx = e.x + e.dir * ENEMY_SPEED;
      const ahead = e.dir > 0 ? fdiv(nx + ENEMY_W - 1, TILE) : fdiv(nx, TILE);
      const row = fdiv(e.y + ENEMY_H - 1, TILE);
      const t = this.tile(ahead, row);
      if (SOLIDS.has(t) || HAZARDS.has(t) || !SOLIDS.has(this.tile(ahead, row + 1))) e.dir = -e.dir;
      else e.x = nx;
      if (this.done) continue;
      if (this.x < e.x + ENEMY_W && this.x + this.W > e.x && this.y < e.y + ENEMY_H && this.y + this.H > e.y) {
        if (this.vy > 0 && this.y + this.H - e.y <= STOMP_MARGIN) { e.alive = false; this.vy = -STOMP_V; this.onGround = false; }
        else this.dead = true;
      }
    }
  }

  /** Same shape as Python Game.snapshot() exported to JSON. */
  snapshot(): unknown[] {
    return [this.x, this.y, this.vx, this.vy, this.onGround, this.dead, this.won, this.coins, this.frame,
      this.enemies.map((e) => [e.x, e.dir, e.alive]), this.platforms.map((p) => p.x)];
  }
}
