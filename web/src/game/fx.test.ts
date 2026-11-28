import { describe, expect, it } from "vitest";
import { ACTION_BUTTONS, NO_BUTTONS } from "./actions";
import { Game } from "./engine";
import { Fx } from "./fx";
import { parseLevel } from "./levels";

const H = 15;
function level(rows: string[], width = 60) {
  const lines = Array(H - rows.length).fill(".".repeat(width));
  return parseLevel([...lines, ...rows.map((r) => r.padEnd(width, "."))].join("\n"), "1-1");
}
const flat = (above: string) => level([above, "#".repeat(60), "#".repeat(60)]);

describe("Fx camera", () => {
  it("eases towards the player instead of jumping, and stays inside the level", () => {
    const g = new Game(flat("P" + ".".repeat(57) + "F"));
    const fx = new Fx();
    fx.snap(g);
    expect(fx.cam).toBe(0);
    for (let i = 0; i < 400; i++) {
      g.tick(ACTION_BUTTONS[6]);
      const before = fx.cam;
      fx.update(g);
      expect(fx.cam - before).toBeLessThan(12); // no snapping
      expect(fx.cam).toBeGreaterThanOrEqual(0);
      expect(fx.cam).toBeLessThanOrEqual(60 * 16 - 256);
    }
    expect(fx.cam).toBeGreaterThan(100);
  });
});

describe("Fx sound events", () => {
  it("reports jump, land, coin, stomp, spring, death and win as they happen", () => {
    const seen = new Set<string>();
    const run = (g: Game, actions: (i: number) => number, n: number) => {
      const fx = new Fx();
      fx.snap(g);
      for (let i = 0; i < n && !g.done; i++) {
        g.tick(ACTION_BUTTONS[actions(i)]);
        fx.update(g);
        fx.events.forEach((e) => seen.add(e));
      }
      for (let i = 0; i < 3; i++) {
        fx.update(g);
        fx.events.forEach((e) => seen.add(e));
      }
    };
    run(new Game(flat("P.o..F")), (i) => (i < 6 ? 4 : 2), 200); // jump, land, coin, win
    run(new Game(level(["P", ".", ".", ".", ".", "e", "#".repeat(60), "#".repeat(60)])), () => 0, 60); // stomp
    run(new Game(level(["P", ".", ".", "s", "#".repeat(60), "#".repeat(60)])), () => 0, 30); // spring
    run(new Game(flat("P...^")), () => 2, 80); // death
    expect([...seen].sort()).toEqual(["coin", "death", "jump", "land", "spring", "stomp", "win"]);
  });
});

describe("Fx events", () => {
  it("puffs dust and squashes when the bot lands", () => {
    const g = new Game(level(["P", ".", ".", "#".repeat(60), "#".repeat(60)]));
    const fx = new Fx();
    fx.snap(g);
    let landed = false;
    for (let i = 0; i < 40 && !landed; i++) {
      g.tick(NO_BUTTONS);
      fx.update(g);
      landed = fx.squash > 0;
    }
    expect(landed).toBe(true);
    expect(fx.particles.length).toBeGreaterThan(0);
  });

  it("sparkles on coins and shakes on death, but not with reduced motion", () => {
    for (const reduced of [false, true]) {
      const g = new Game(flat("P.o...^"));
      const fx = new Fx(reduced);
      fx.snap(g);
      let sawCoin = false;
      let maxShake = 0;
      for (let i = 0; i < 80 && !g.dead; i++) {
        g.tick(ACTION_BUTTONS[2]);
        const n = fx.particles.length;
        fx.update(g);
        if (g.coins === 1 && fx.particles.length > n) sawCoin = true;
        maxShake = Math.max(maxShake, fx.shake);
      }
      expect(g.dead).toBe(true);
      expect(sawCoin).toBe(true);
      expect(maxShake > 0).toBe(!reduced);
    }
  });

  it("particles fade out and are removed", () => {
    const g = new Game(flat("P.o"));
    const fx = new Fx();
    fx.snap(g);
    for (let i = 0; i < 20; i++) {
      g.tick(ACTION_BUTTONS[2]);
      fx.update(g);
    }
    for (let i = 0; i < 200; i++) fx.update(g);
    expect(fx.particles.filter((p) => p.life > 0).length).toBe(fx.particles.length);
    expect(fx.particles.length).toBeLessThan(5);
  });
});
