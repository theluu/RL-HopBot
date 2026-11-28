import type { Buttons } from "./actions";

const MAP: Record<string, keyof Buttons> = {
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
  Space: "jump", ArrowUp: "jump", KeyW: "jump",
  ShiftLeft: "run", ShiftRight: "run",
};

/** Which game buttons are held right now, from keyboard codes or on-screen touch buttons. */
export class KeyInput {
  private held = new Set<string>();

  /** Returns true if the key is a game key (so the caller can preventDefault). */
  down(code: string): boolean {
    if (!(code in MAP)) return false;
    this.held.add(code);
    return true;
  }

  up(code: string): boolean {
    this.held.delete(code);
    return code in MAP;
  }

  releaseAll() {
    this.held.clear();
  }

  buttons(): Buttons {
    const b: Buttons = { left: false, right: false, jump: false, run: false };
    for (const c of this.held) b[MAP[c]] = true;
    return b;
  }
}
