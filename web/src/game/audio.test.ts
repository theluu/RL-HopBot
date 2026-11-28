import { describe, expect, it } from "vitest";
import { loadSettings, saveSettings } from "./audio";

describe("sound settings", () => {
  it("defaults to effects on, music off, and remembers changes", () => {
    const store = new Map<string, string>();
    const s = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(loadSettings(s)).toEqual({ sfx: true, music: false, volume: 0.6 });
    saveSettings(s, { sfx: false, music: true, volume: 0.3 });
    expect(loadSettings(s)).toEqual({ sfx: false, music: true, volume: 0.3 });
  });
  it("ignores broken saved values", () => {
    const s = { getItem: () => "{not json", setItem: () => {} };
    expect(loadSettings(s)).toEqual({ sfx: true, music: false, volume: 0.6 });
  });
});
