import { describe, expect, it } from "vitest";
import { ACTION_BUTTONS } from "./actions";
import { Game } from "./engine";
import { LEVEL_IDS, loadLevel, parseLevel, FLAG, SOLID } from "./levels";
import parity from "./parity.json";

type Run = { actions: number[]; snaps: unknown[][] };
const P = parity as Record<string, { solver: Run; ai: Run }>;

describe("levels", () => {
  it("parses tiles, entities and metadata like the Python loader", () => {
    const lv = parseLevel(";name Thử\n;time 99\n" + ["P..e.===.F", "##########"].join("\n"), "2-3");
    expect(lv.name).toBe("Thử");
    expect(lv.timeLimit).toBe(99);
    expect(lv.start).toEqual([0, 0]);
    expect(lv.enemies).toEqual([[3, 0]]);
    expect(lv.platforms).toEqual([[5, 0, 3]]);
    expect(lv.grid[1][0]).toBe(SOLID);
    expect(lv.grid[0][9]).toBe(FLAG);
    expect([lv.world, lv.stage]).toEqual([2, 3]);
  });
  it("bundles all 8 levels", () => {
    expect(LEVEL_IDS).toEqual(["1-1", "1-2", "1-3", "2-1", "2-2", "2-3", "3-1", "3-2"]);
    expect(loadLevel("3-2").name).toBe("Tháp lửa");
  });
});

describe("TypeScript engine matches the Python engine", () => {
  for (const id of LEVEL_IDS) {
    for (const kind of ["solver", "ai"] as const) {
      it(`${id} ${kind}: every step's state is identical`, () => {
        const run = P[id][kind];
        const g = new Game(loadLevel(id));
        run.actions.forEach((a, i) => {
          g.step(ACTION_BUTTONS[a]);
          expect(g.snapshot(), `step ${i}`).toEqual(run.snaps[i]);
        });
        expect(g.won).toBe(true);
      });
    }
  }
});
