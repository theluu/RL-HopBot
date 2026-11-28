/** View-only effects: smooth camera, squash, run cycle and particles. Never touches game state. */
import { Game, SUB } from "./engine";

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  gravity: number;
}

const VIEW_W = 256;
const T = 16;

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CONFETTI = ["#f2c230", "#1a9e9e", "#d9472b", "#9c52c8", "#5ea848", "#ffffff"];

export class Fx {
  cam = 0;
  look = 0;
  shake = 0;
  squash = 0;
  runPhase = 0;
  t = 0;
  particles: Particle[] = [];
  /** What happened during the last update (for sound): jump, land, coin, stomp, spring, death, win. */
  events: string[] = [];
  private rand = rng(7);
  private prev = { onGround: false, coins: 0, dead: false, won: false, alive: 0, vy: 0 };

  constructor(readonly reduced = false) {}

  private target(g: Game) {
    const px = g.x / SUB + g.W / SUB / 2;
    return Math.min(Math.max(px - 112 + this.look, 0), Math.max(0, g.ncols * T - VIEW_W));
  }

  /** Jump the camera to the player (new run / respawn) and forget old events. */
  snap(g: Game) {
    this.look = 0;
    this.cam = this.target(g);
    this.squash = 0;
    this.prev = { onGround: g.onGround, coins: g.coins, dead: g.dead, won: g.won, alive: g.enemies.filter((e) => e.alive).length, vy: g.vy };
  }

  /** Call once per simulated frame, after the game ticked. */
  update(g: Game) {
    this.t++;
    this.events = [];
    const want = g.vx > 6 ? 32 : g.vx < -6 ? -32 : this.look;
    this.look += (want - this.look) * 0.03;
    this.cam += Math.max(-10, Math.min(10, (this.target(g) - this.cam) * 0.12));
    this.runPhase += Math.abs(g.vx) / 140;
    if (this.squash > 0) this.squash--;
    this.shake *= 0.85;
    if (this.shake < 0.2) this.shake = 0;

    const feetX = g.x / SUB + 6;
    const feetY = (g.y + g.H) / SUB;
    const cx = feetX;
    const cy = g.y / SUB + 7;
    const alive = g.enemies.filter((e) => e.alive).length;
    const p = this.prev;
    if (!p.onGround && g.onGround && !g.dead) {
      this.events.push("land");
      this.squash = 7;
      this.burst(cx, feetY, 6, ["#e9efe9", "#c9d2cb"], 0.8, -0.6, 0.05, 16);
    }
    if (p.vy >= 0 && g.vy <= -100) this.events.push("spring");
    else if (p.vy >= 0 && g.vy < 0 && (p.onGround || g.coyote === 0) && alive === p.alive) this.events.push("jump");
    if (p.vy >= 0 && g.vy < 0 && p.onGround) this.burst(cx, feetY, 4, ["#e9efe9"], 0.6, -0.3, 0.04, 12);
    if (g.onGround && Math.abs(g.vx) > 20 && this.t % 7 === 0) this.burst(cx - Math.sign(g.vx) * 5, feetY, 1, ["#dfe6e0"], 0.3, -0.4, 0.02, 14);
    if (g.coins > p.coins) this.events.push("coin");
    if (g.coins > p.coins) this.burst(cx, cy - 6, 12, ["#ffe98c", "#f2c230", "#ffffff"], 1.6, -1.2, 0.03, 26);
    if (alive < p.alive && !g.dead) {
      this.events.push("stomp");
      this.burst(cx, feetY + 4, 14, ["#9c52c8", "#c48be0", "#18181f"], 1.8, -1.6, 0.12, 30);
      this.kick(3);
    }
    if (g.dead && !p.dead) {
      this.events.push("death");
      this.burst(cx, cy, 24, ["#28bebe", "#18181f", "#ecf6fa", "#fad23c"], 2.4, -2.4, 0.14, 50);
      this.kick(7);
    }
    if (g.won && !p.won) {
      this.events.push("win");
      const fx = g.flagX / SUB + 8;
      for (let i = 0; i < (this.reduced ? 20 : 70); i++) this.burst(fx, 40 + this.rand() * 20, 1, CONFETTI, 2.6, -1.5, 0.05, 90);
    }
    this.prev = { onGround: g.onGround, coins: g.coins, dead: g.dead, won: g.won, alive, vy: g.vy };

    for (const q of this.particles) {
      q.x += q.vx;
      q.y += q.vy;
      q.vy += q.gravity;
      q.vx *= 0.98;
      q.life--;
    }
    this.particles = this.particles.filter((q) => q.life > 0);
  }

  private kick(amount: number) {
    if (!this.reduced) this.shake = Math.max(this.shake, amount);
  }

  private burst(x: number, y: number, n: number, colors: string[], speed: number, up: number, gravity: number, life: number) {
    const count = this.reduced ? Math.ceil(n / 3) : n;
    for (let i = 0; i < count; i++) {
      const a = this.rand() * Math.PI * 2;
      const s = speed * (0.4 + this.rand() * 0.8);
      const l = life * (0.6 + this.rand() * 0.6);
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6 + up * this.rand(), life: l, max: l,
        size: 1 + Math.floor(this.rand() * 2.5), color: colors[Math.floor(this.rand() * colors.length)], gravity });
    }
  }
}
