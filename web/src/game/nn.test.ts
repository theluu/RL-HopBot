import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ACTION_BUTTONS } from "./actions";
import aiRuns from "./ai-runs.json";
import { Game } from "./engine";
import { loadLevel } from "./levels";
import { Network } from "./nn";
import cases from "./nn-parity.json";
import { observe } from "./observe";

const dir = resolve(process.cwd(), "public/static-data");
const meta = JSON.parse(readFileSync(resolve(dir, "model.json"), "utf8"));
const buf = readFileSync(resolve(dir, "model.bin"));
const net = new Network(meta, new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4));

type Case = { level: string; actions: number[]; grid: number[]; vec: number[]; logits: number[]; value: number; conv1_sum: number };

describe("observation port", () => {
  it("builds the same 7x24x40 grid and 6 numbers as the Python env", () => {
    for (const c of cases as Case[]) {
      const lv = loadLevel(c.level);
      const g = new Game(lv);
      c.actions.forEach((a) => g.step(ACTION_BUTTONS[a]));
      const o = observe(g, c.actions.length, lv.timeLimit);
      expect(Array.from(o.grid)).toEqual(c.grid);
      o.vec.forEach((v, i) => expect(v).toBeCloseTo(c.vec[i], 5));
    }
  });
});

describe("network port", () => {
  it("gives the same outputs as PyTorch", () => {
    for (const c of cases as Case[]) {
      const out = net.forward(Float32Array.from(c.grid), Float32Array.from(c.vec));
      out.logits.forEach((v, i) => expect(v).toBeCloseTo(c.logits[i], 3));
      expect(out.value).toBeCloseTo(c.value, 3);
      expect(out.conv1.reduce((s, v) => s + v, 0)).toBeCloseTo(c.conv1_sum, 1);
    }
  });

  it("plays exactly the AI's recorded moves when it drives the game itself", () => {
    const runs = aiRuns as Record<string, number[]>;
    for (const id of ["1-1", "2-2", "3-2"]) {
      const lv = loadLevel(id);
      const g = new Game(lv);
      const moves: number[] = [];
      for (let i = 0; i < 2000 && !g.done; i++) {
        const a = net.act(observe(g, i, lv.timeLimit));
        moves.push(a);
        g.step(ACTION_BUTTONS[a]);
      }
      expect(moves).toEqual(runs[id]);
      expect(g.won).toBe(true);
    }
  }, 60_000);
});
