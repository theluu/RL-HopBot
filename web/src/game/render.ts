/** Canvas renderer: parallax backgrounds, animated sprites, particles and lighting.
 *  Pure view code: reads Game + Fx, never changes them. Drawn at 3x so the camera can glide smoothly. */
import { ENEMY_W, Game, SUB, TILE } from "./engine";
import type { Fx } from "./fx";
import { BRICK, COIN, FLAG, LAVA, SOLID, SPIKE, SPIKE_DOWN, SPRING } from "./levels";

export const VIEW_W = 256, VIEW_H = 240, SCALE = 3;
const T = 16;
type RGB = [number, number, number];
const rgb = (c: RGB, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

interface World {
  sky: [string, string];
  top: RGB; body: RGB; dark: RGB; brick: RGB; mortar: RGB;
  dark_world: boolean;
}
const WORLDS: Record<number, World> = {
  1: { sky: ["#7fcbe6", "#d6f3e5"], top: [94, 176, 72], body: [176, 122, 74], dark: [132, 86, 52], brick: [214, 132, 76], mortar: [150, 84, 46], dark_world: false },
  2: { sky: ["#0f1424", "#26304a"], top: [126, 146, 178], body: [70, 82, 104], dark: [48, 56, 74], brick: [98, 112, 140], mortar: [56, 64, 84], dark_world: true },
  3: { sky: ["#170a1e", "#40182c"], top: [138, 118, 128], body: [88, 74, 84], dark: [60, 50, 58], brick: [140, 64, 64], mortar: [80, 36, 40], dark_world: true },
};

// ---------------------------------------------------------------- sprites
const ROBOT_BODY = [".....kk.....", "......k.....", "..kkkkkkkk..", ".kttttttttk.", ".kttwwwwwwk.", ".kttwkwkwwk.", ".kttwwwwwwk.",
  ".kttttttttk.", "..kkkkkkkk..", "..kttttttk..", "..kttyyttk..", "..kkkkkkkk.."];
const LEGS: Record<string, string[]> = {
  idle: ["..kk....kk..", ".kkk....kkk."],
  runA: ["...kk..kk...", "..kk.....kk."],
  runB: ["..kk...kk...", ".kk.....kk.."],
  jump: ["...kk..kk...", "...kk..kk..."],
  fall: ["..kk....kk..", "..kk....kk.."],
};
const BLINK_ROW = ".kttwwwwwwk.";
const BLOB = ["....pppppp....", "..pppppppppp..", ".pppppppppppp.", ".ppwwppppwwpp.", "pppwkppppwkppp", "pppwkppppwkppp", "pppppppppppppp",
  "pppppkkkkppppp", "pppppppppppppp", ".pppppppppppp.", ".pppppppppppp.", "..pppppppppp.."];
const BLOB_FEET = [["..pp..pp..pp..", "..k...k...k..."], ["...pp..pp..pp.", "...k...k...k.."]];
const COLORS: Record<string, RGB> = { k: [30, 34, 44], t: [40, 190, 190], w: [236, 246, 250], y: [250, 210, 60], p: [156, 82, 200], l: [196, 139, 224] };
const GHOST: Record<string, RGB> = { k: [120, 80, 10], t: [250, 210, 60], w: [255, 250, 230], y: [217, 71, 43] };

function canvasOf(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function pixels(w: number, h: number, px: (x: number, y: number) => RGB | null) {
  const c = canvasOf(w, h);
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = px(x, y);
      if (!v) continue;
      const i = (y * w + x) * 4;
      img.data.set([v[0], v[1], v[2], 255], i);
    }
  ctx.putImageData(img, 0, 0);
  return c;
}

const fromRows = (rows: string[], colors: Record<string, RGB>, flip = false) =>
  pixels(rows[0].length, rows.length, (x, y) => colors[rows[y][flip ? rows[0].length - 1 - x : x]] ?? null);

function robotSprites(colors: Record<string, RGB>) {
  const out: Record<string, [HTMLCanvasElement, HTMLCanvasElement]> = {};
  for (const [k, legs] of Object.entries(LEGS)) {
    const rows = [...ROBOT_BODY, ...legs];
    out[k] = [fromRows(rows, colors), fromRows(rows, colors, true)];
    if (k === "idle") {
      const blink = [...rows];
      blink[5] = BLINK_ROW;
      out.blink = [fromRows(blink, colors), fromRows(blink, colors, true)];
    }
  }
  return out;
}

// ---------------------------------------------------------------- tiles
function tiles(w: World) {
  const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) & 7;
  const ground = (top: boolean, variant: number) =>
    pixels(T, T, (x, y) => {
      if (top) {
        if (y === 0 && hash(x + variant * 5, 1) < 3) return null; // ragged grass edge
        if (y < 4) return y === 3 ? [w.top[0] * 0.8, w.top[1] * 0.8, w.top[2] * 0.8] as RGB : w.top;
        if (y === 4 && hash(x, variant) < 2) return w.top;
      }
      if ((y % 5 === 0 && x % 7 === 0) || (y % 5 === 2 && x % 7 === 3)) return w.dark;
      return w.body;
    });
  const silver: RGB = [214, 218, 228];
  const shade: RGB = [150, 156, 170];
  const spike = (x: number, y: number): RGB | null => {
    if (y >= T - 2) return [110, 114, 126];
    for (const cx of [4, 12]) {
      const half = (y - 2) / 3.2;
      if (y >= 2 && Math.abs(x + 0.5 - cx) <= half) return x < cx ? silver : shade;
    }
    return null;
  };
  return {
    groundTop: [ground(true, 0), ground(true, 1)],
    ground: [ground(false, 0), ground(false, 1)],
    brick: pixels(T, T, (x, y) => ((y >= 7 && y < 9) || y === 15 || (y < 8 && x === 7) || (y >= 8 && x === 15) ? w.mortar : y === 0 || y === 9 ? [Math.min(255, w.brick[0] + 30), Math.min(255, w.brick[1] + 30), Math.min(255, w.brick[2] + 30)] : w.brick)),
    spike: pixels(T, T, spike),
    spikeDown: pixels(T, T, (x, y) => spike(x, T - 1 - y)),
    coin: pixels(T, T, (x, y) => {
      const r = (y - 7.5) ** 2 / 36 + (x - 7.5) ** 2 / 20;
      return r <= 0.3 ? [255, 240, 160] : r <= 0.75 ? [250, 200, 40] : r <= 1 ? [190, 130, 20] : null;
    }),
    spring: pixels(T, T, (x, y) => (y < 3 ? [230, 60, 70] : y === 3 ? [160, 30, 40] : y >= 14 ? [90, 90, 100] : (y - 4) % 3 === 0 && x >= 3 && x < 13 ? [200, 200, 210] : (y - 5) % 3 === 0 && x >= 4 && x < 12 ? [120, 120, 130] : null)),
  };
}

// ---------------------------------------------------------------- backgrounds (procedural, built once per world)
const BG_W = 512;

function layer(draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = canvasOf(BG_W, VIEW_H);
  draw(c.getContext("2d")!);
  return c;
}

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function backgrounds(world: number) {
  const r = seeded(world * 999 + 1);
  if (world === 1)
    return [
      { f: 0.12, c: layer((ctx) => {
        ctx.fillStyle = "#b5dfc0";
        ctx.beginPath();
        ctx.moveTo(0, VIEW_H);
        for (let x = 0; x <= BG_W; x += 4) ctx.lineTo(x, 150 - 26 * Math.sin((x / BG_W) * Math.PI * 4) - 10 * Math.sin((x / BG_W) * Math.PI * 10));
        ctx.lineTo(BG_W, VIEW_H);
        ctx.fill();
      }) },
      { f: 0.25, drift: 0.08, c: layer((ctx) => {
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        for (let i = 0; i < 5; i++) {
          const x = i * 104 + r() * 40, y = 26 + r() * 50;
          for (const [dx, dy, rr] of [[0, 0, 10], [12, -5, 12], [25, 0, 9], [12, 3, 10]]) {
            ctx.beginPath();
            ctx.arc(x + dx, y + dy, rr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }) },
      { f: 0.45, c: layer((ctx) => {
        ctx.fillStyle = "#86c98f";
        ctx.beginPath();
        ctx.moveTo(0, VIEW_H);
        for (let x = 0; x <= BG_W; x += 4) ctx.lineTo(x, 182 - 16 * Math.sin((x / BG_W) * Math.PI * 6 + 1));
        ctx.lineTo(BG_W, VIEW_H);
        ctx.fill();
        for (let i = 0; i < 9; i++) {
          const x = i * 57 + r() * 20;
          const y = 182 - 16 * Math.sin((x / BG_W) * Math.PI * 6 + 1);
          ctx.fillStyle = "#6a9e5c";
          ctx.fillRect(x - 1, y - 12, 3, 12);
          ctx.fillStyle = "#4f8f4a";
          ctx.beginPath();
          ctx.arc(x, y - 16, 8, 0, Math.PI * 2);
          ctx.fill();
        }
      }) },
    ];
  if (world === 2)
    return [
      { f: 0.15, c: layer((ctx) => {
        ctx.fillStyle = "#18203a";
        ctx.beginPath();
        ctx.moveTo(0, VIEW_H);
        for (let x = 0; x <= BG_W; x += 8) ctx.lineTo(x, 120 + r() * 30);
        ctx.lineTo(BG_W, VIEW_H);
        ctx.fill();
        for (let i = 0; i < 7; i++) {
          const x = 30 + i * 70 + r() * 20, y = 140 + r() * 40;
          const col = i % 2 ? "#a77bff" : "#3fe0d0";
          const g = ctx.createRadialGradient(x, y, 0, x, y, 26);
          g.addColorStop(0, col + "55");
          g.addColorStop(1, col + "00");
          ctx.fillStyle = g;
          ctx.fillRect(x - 26, y - 26, 52, 52);
          ctx.fillStyle = col;
          for (const [dx, h] of [[-4, 10], [0, 16], [4, 8]]) {
            ctx.beginPath();
            ctx.moveTo(x + dx - 3, y);
            ctx.lineTo(x + dx, y - h);
            ctx.lineTo(x + dx + 3, y);
            ctx.fill();
          }
        }
      }) },
      { f: 0.32, c: layer((ctx) => {
        ctx.fillStyle = "#2a3450";
        for (let i = 0; i < 14; i++) {
          const x = i * 37 + r() * 12, h = 14 + r() * 34;
          ctx.beginPath();
          ctx.moveTo(x - 7, 0);
          ctx.lineTo(x, h);
          ctx.lineTo(x + 7, 0);
          ctx.fill();
        }
      }) },
    ];
  return [
    { f: 0.2, c: layer((ctx) => {
      for (let y = 30; y < VIEW_H; y += 10)
        for (let x = (y / 10) % 2 ? 0 : 10; x < BG_W; x += 20) {
          ctx.fillStyle = r() < 0.5 ? "#2b1530" : "#30182f";
          ctx.fillRect(x, y, 19, 9);
        }
      for (let i = 0; i < 4; i++) {
        const x = 40 + i * 128;
        ctx.fillStyle = "#120714";
        ctx.beginPath();
        ctx.moveTo(x, 120);
        ctx.lineTo(x, 80);
        ctx.arc(x + 14, 80, 14, Math.PI, 0);
        ctx.lineTo(x + 28, 120);
        ctx.fill();
        ctx.fillStyle = "#6d5a9c";
        ctx.beginPath();
        ctx.arc(x + 20, 82, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }) },
    { f: 0.45, c: layer((ctx) => {
      ctx.fillStyle = "#1d0c1f";
      for (let i = 0; i < 4; i++) ctx.fillRect(i * 128 + 100, 40, 18, VIEW_H);
      ctx.fillStyle = "#2a1329";
      for (let i = 0; i < 4; i++) ctx.fillRect(i * 128 + 96, 40, 26, 8);
    }) },
  ];
}

const TORCH_SPACING = 128;

// ---------------------------------------------------------------- renderer
export interface DrawOptions {
  ghost?: Game | null;
}

export function createRenderer(canvas: HTMLCanvasElement) {
  canvas.width = VIEW_W * SCALE;
  canvas.height = VIEW_H * SCALE;
  const ctx = canvas.getContext("2d")!;
  let worldId = 0;
  let w = WORLDS[1];
  let tl = tiles(w);
  let bg = backgrounds(1);
  let sky: CanvasGradient | null = null;
  const robot = robotSprites(COLORS);
  const ghostSpr = robotSprites(GHOST);
  const blobs = BLOB_FEET.map((f) => fromRows([...BLOB, ...f], COLORS));

  function setWorld(id: number) {
    if (id === worldId) return;
    worldId = id;
    w = WORLDS[id];
    tl = tiles(w);
    bg = backgrounds(id);
    sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, w.sky[0]);
    sky.addColorStop(1, w.sky[1]);
  }

  function drawRobot(g: Game, fx: Fx | null, set: typeof robot, alpha = 1) {
    const left = g.vx < 0 ? 1 : 0;
    let pose = "idle";
    if (!g.onGround) pose = g.vy < 0 ? "jump" : "fall";
    else if (Math.abs(g.vx) > 2) pose = Math.floor(fx?.runPhase ?? g.frame / 6) % 2 ? "runA" : "runB";
    else if ((fx?.t ?? g.frame) % 180 < 6) pose = "blink";
    const img = set[pose][left];
    const x = g.x / SUB, y = g.y / SUB;
    const s = fx ? fx.squash / 7 : 0;
    const sx = 1 + 0.22 * s, sy = 1 - 0.22 * s;
    const bob = pose.startsWith("run") ? (Math.floor(fx?.runPhase ?? 0) % 2) * -0.6 : 0;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, x + 6 - 6 * sx, y + 14 - 14 * sy + bob, 12 * sx, 14 * sy);
    ctx.globalAlpha = 1;
  }

  function glow(x: number, y: number, r: number, color: string, a: number) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color.replace("A", String(a)));
    g.addColorStop(1, color.replace("A", "0"));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function draw(g: Game, fx: Fx, opts: DrawOptions = {}) {
    setWorld(g.level.world);
    const t = fx.t;
    const shakeX = fx.shake ? Math.sin(t * 1.7) * fx.shake : 0;
    const shakeY = fx.shake ? Math.cos(t * 2.3) * fx.shake * 0.6 : 0;
    const cam = Math.round(fx.cam * SCALE) / SCALE;
    ctx.imageSmoothingEnabled = false;

    // sky + parallax (screen space)
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.fillStyle = sky!;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (worldId === 1) {
      glow(212, 40, 46, "rgba(255,244,200,A)", 0.9);
      ctx.fillStyle = "#fff6d0";
      ctx.beginPath();
      ctx.arc(212, 40, 13, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const L of bg) {
      const off = -(((cam * L.f + t * ((L as { drift?: number }).drift ?? 0)) % BG_W) + BG_W) % BG_W;
      ctx.drawImage(L.c, Math.round(off * SCALE) / SCALE, 0);
      ctx.drawImage(L.c, Math.round((off + BG_W) * SCALE) / SCALE, 0);
    }
    if (worldId === 3) {
      // flickering torches on the far wall
      const f = 0.2;
      for (let k = Math.floor((cam * f) / TORCH_SPACING) - 1; k < Math.floor((cam * f) / TORCH_SPACING) + 4; k++) {
        const x = k * TORCH_SPACING + 84 - cam * f;
        const flick = 1 + 0.15 * Math.sin(t * 0.3 + k * 2) + 0.08 * Math.sin(t * 0.83 + k);
        glow(x, 96, 30 * flick, "rgba(255,150,60,A)", 0.45);
        ctx.fillStyle = "#3a2420";
        ctx.fillRect(x - 1, 98, 3, 10);
        ctx.fillStyle = "#ffb23c";
        ctx.fillRect(x - 2, 92 - flick * 2, 5, 6 * flick);
        ctx.fillStyle = "#fff1a8";
        ctx.fillRect(x - 1, 95 - flick, 3, 3);
      }
    }

    // world space
    ctx.setTransform(SCALE, 0, 0, SCALE, Math.round((-cam + shakeX) * SCALE), Math.round(shakeY * SCALE));
    const first = Math.max(0, Math.floor(cam / T) - 1);
    const last = Math.min(g.ncols - 1, first + VIEW_W / T + 2);
    const lavaTiles: [number, number][] = [];
    for (let ty = 0; ty < g.nrows; ty++)
      for (let tx = first; tx <= last; tx++) {
        const code = g.rows[ty][tx];
        if (!code) continue;
        const x = tx * T, y = ty * T;
        const above = ty > 0 ? g.rows[ty - 1][tx] : 0;
        const v = (tx + ty) & 1;
        if (code === SOLID) ctx.drawImage(above === SOLID || above === BRICK ? tl.ground[v] : tl.groundTop[v], x, y);
        else if (code === BRICK) ctx.drawImage(tl.brick, x, y);
        else if (code === SPIKE) ctx.drawImage(tl.spike, x, y);
        else if (code === SPIKE_DOWN) ctx.drawImage(tl.spikeDown, x, y);
        else if (code === SPRING) ctx.drawImage(tl.spring, x, y);
        else if (code === COIN) {
          const s = Math.abs(Math.cos(t * 0.08 + tx * 0.7));
          const bob = Math.sin(t * 0.06 + tx) * 1.2;
          ctx.drawImage(tl.coin, x + 8 - 8 * Math.max(0.15, s), y + bob, 16 * Math.max(0.15, s), 16);
        } else if (code === LAVA) {
          lavaTiles.push([x, y]);
          ctx.fillStyle = "#e0521c";
          ctx.fillRect(x, y, T, T);
          ctx.fillStyle = "#ff9a2e";
          for (let i = 0; i < T; i += 2) {
            const h = 3 + Math.sin((x + i) / 5 + t * 0.08) * 2;
            ctx.fillRect(x + i, y, 2, h);
          }
          if ((tx * 7 + Math.floor(t / 20)) % 9 === 0) {
            ctx.fillStyle = "#ffe08a";
            ctx.fillRect(x + ((tx * 5) % 12), y + 2 + ((t / 3) % 6), 2, 2);
          }
        } else if (code === FLAG) {
          ctx.fillStyle = "#e6e6e6";
          ctx.fillRect(x + 7, y, 2, T);
          ctx.fillStyle = "#b8b8b8";
          ctx.fillRect(x + 8, y, 1, T);
        }
      }

    // flag cloth + finial
    const fx0 = g.flagX;
    const ftx = fx0 / TILE;
    const ftop = g.rows.findIndex((row) => row[ftx] === FLAG);
    if (ftop >= 0) {
      const px = ftx * T + 9, py = ftop * T + 1;
      ctx.fillStyle = "#f2c230";
      ctx.beginPath();
      ctx.arc(px - 1, py - 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e63c50";
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let i = 0; i <= 14; i += 2) ctx.lineTo(px + i, py + Math.sin(t * 0.15 - i * 0.5) * 1.5 * (i / 14));
      for (let i = 14; i >= 0; i -= 2) ctx.lineTo(px + i, py + 9 + Math.sin(t * 0.15 - i * 0.5) * 1.5 * (i / 14) - (i / 14) * 2);
      ctx.fill();
    }

    for (const p of g.platforms) {
      const x = p.x / SUB, y = p.y / SUB, wpx = p.w / SUB;
      ctx.fillStyle = "#7a4e2a";
      ctx.fillRect(x, y, wpx, 7);
      ctx.fillStyle = "#c4945c";
      ctx.fillRect(x, y, wpx, 2);
      ctx.fillStyle = "#5c3a1e";
      for (let i = 4; i < wpx; i += 12) ctx.fillRect(x + i, y + 3, 2, 2);
    }

    g.enemies.forEach((e, i) => {
      if (!e.alive) return;
      const wob = Math.sin(t * 0.15 + i) * 0.07;
      const img = blobs[Math.floor(t / 10 + i) % 2];
      const ex = e.x / SUB, ey = e.y / SUB, s = ENEMY_W / SUB;
      ctx.save();
      if (e.dir > 0) {
        ctx.translate(ex + s, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0 - (s * wob) / 2, ey - s * wob, s * (1 + wob), s * (1 - wob) + s * wob);
      } else ctx.drawImage(img, ex - (s * wob) / 2, ey - s * wob, s * (1 + wob), s * (1 - wob) + s * wob);
      ctx.restore();
    });

    const ghost = opts.ghost;
    if (ghost && !ghost.won) {
      const gx = ghost.x / SUB;
      if (gx > cam - 12 && gx < cam + VIEW_W) {
        drawRobot(ghost, null, ghostSpr, 0.55);
        ctx.font = "bold 6px sans-serif";
        ctx.fillStyle = "rgba(250,210,60,0.9)";
        ctx.fillText("AI", gx + 2, ghost.y / SUB - 3);
      } else {
        const right = gx >= cam + VIEW_W;
        const ax = right ? cam + VIEW_W - 14 : cam + 4;
        const ay = Math.min(VIEW_H - 30, Math.max(20, ghost.y / SUB));
        ctx.fillStyle = "rgba(24,24,32,0.65)";
        ctx.fillRect(ax - 2, ay - 8, 14, 14);
        ctx.fillStyle = "#fad23c";
        ctx.font = "bold 7px sans-serif";
        ctx.fillText(right ? "AI›" : "‹AI", ax - 1, ay + 2);
      }
    }
    if (!g.dead) {
      if (w.dark_world) {
        // the robot's own light, so it stays readable against dark caves and castle walls
        ctx.globalCompositeOperation = "lighter";
        glow(g.x / SUB + 6, g.y / SUB + 6, 22, "rgba(80,220,220,A)", 0.28);
        ctx.globalCompositeOperation = "source-over";
      }
      drawRobot(g, fx, robot);
    }

    for (const q of fx.particles) {
      ctx.globalAlpha = Math.max(0, q.life / q.max);
      ctx.fillStyle = q.color;
      ctx.fillRect(q.x, q.y, q.size, q.size);
    }
    ctx.globalAlpha = 1;

    if (w.dark_world) {
      ctx.globalCompositeOperation = "lighter";
      for (const [x, y] of lavaTiles) glow(x + 8, y + 4, 26, "rgba(255,110,30,A)", 0.22);
      ctx.globalCompositeOperation = "source-over";
      // soft vignette
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      const v = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 60, VIEW_W / 2, VIEW_H / 2, 190);
      v.addColorStop(0, "rgba(0,0,0,0)");
      v.addColorStop(1, "rgba(0,0,0,0.45)");
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  return { draw };
}
