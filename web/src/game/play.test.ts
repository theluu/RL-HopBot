import { describe, expect, it } from "vitest";
import { KeyInput } from "./input";
import { aiFinishFrame, bestTimes, formatTime, raceResult } from "./race";
import { loadLevel } from "./levels";
import parity from "./parity.json";
import aiRuns from "./ai-runs.json";

describe("KeyInput", () => {
  it("maps arrows, WASD, space and shift to buttons", () => {
    const k = new KeyInput();
    k.down("ArrowRight");
    k.down("Space");
    k.down("ShiftLeft");
    expect(k.buttons()).toEqual({ left: false, right: true, jump: true, run: true });
    k.up("Space");
    k.down("KeyA");
    expect(k.buttons()).toEqual({ left: true, right: true, jump: false, run: true });
  });
  it("ignores other keys and reports which keys it owns", () => {
    const k = new KeyInput();
    expect(k.down("KeyQ")).toBe(false);
    expect(k.down("ArrowUp")).toBe(true);
    expect(k.buttons().jump).toBe(true);
  });
  it("releases every key when the window loses focus", () => {
    const k = new KeyInput();
    k.down("ArrowRight");
    k.down("KeyW");
    k.releaseAll();
    expect(k.buttons()).toEqual({ left: false, right: false, jump: false, run: false });
  });
});

describe("race", () => {
  it("formats frames as seconds with a Vietnamese decimal comma", () => {
    expect(formatTime(1068)).toBe("17,8 s");
    expect(formatTime(60)).toBe("1,0 s");
  });
  it("says who won and by how much", () => {
    expect(raceResult(1278, 1068)).toBe("AI nhanh hơn bạn 3,5 s");
    expect(raceResult(1000, 1068)).toBe("Bạn nhanh hơn AI 1,1 s!");
    expect(raceResult(1070, 1068)).toBe("Hoà với AI!");
  });
  it("finds the frame the AI ghost touches the flag, same as the Python engine", () => {
    const P = parity as Record<string, { ai: { snaps: unknown[][] } }>;
    const runs = aiRuns as Record<string, number[]>;
    for (const id of ["1-1", "3-2"]) {
      const last = P[id].ai.snaps.at(-1)!;
      expect(aiFinishFrame(loadLevel(id), runs[id])).toBe(last[8]);
    }
  });
  it("keeps the best time per level", () => {
    const store = new Map<string, string>();
    const b = bestTimes({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) });
    expect(b.get("1-1")).toBeNull();
    expect(b.offer("1-1", 1500)).toBe(true);
    expect(b.offer("1-1", 1600)).toBe(false);
    expect(b.offer("1-1", 1400)).toBe(true);
    expect(b.get("1-1")).toBe(1400);
  });
});
