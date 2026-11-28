import { describe, expect, it } from "vitest";
import { clipCaption, linePath, nearest } from "./journey";

describe("linePath", () => {
  it("maps minutes and values into the chart box (y grows downwards)", () => {
    expect(linePath([[0, 0], [60, 1]], 120, 1, 240, 100)).toBe("M0,100L120,0");
  });
  it("draws steps for counts when asked", () => {
    expect(linePath([[0, 0], [10, 2]], 10, 2, 100, 50, true)).toBe("M0,50H100V0");
  });
  it("is empty without points", () => {
    expect(linePath([], 10, 1, 100, 50)).toBe("");
  });
});

describe("nearest", () => {
  it("finds the point closest in time", () => {
    const pts: [number, number][] = [[0, 0], [10, 1], [20, 2]];
    expect(nearest(pts, 14)).toEqual([10, 1]);
    expect(nearest(pts, 16)).toEqual([20, 2]);
  });
});

describe("clipCaption", () => {
  it("says what happened in plain words", () => {
    expect(clipCaption({ minute: 34, reason: "dead", progress: 0.52, actions: [], level: "3-1" })).toBe("Phút 34: hỏng ở 52% quãng đường");
    expect(clipCaption({ minute: 120, reason: "flag", progress: 1, actions: [], level: "3-1" })).toBe("Phút 120: qua màn");
    expect(clipCaption({ minute: 50, reason: "stalled", progress: 0.3, actions: [], level: "3-1" })).toBe("Phút 50: đứng yên ở 30% quãng đường");
  });
});
