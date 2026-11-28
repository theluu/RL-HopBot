/** Buttons held for one frame; the AI holds one of 7 combos for FRAME_SKIP frames. */
export interface Buttons {
  left: boolean;
  right: boolean;
  jump: boolean;
  run: boolean;
}

const b = (left = false, right = false, jump = false, run = false): Buttons => ({ left, right, jump, run });

/** Same order as hopbot/actions.py. */
export const ACTION_BUTTONS: Buttons[] = [b(), b(true), b(false, true), b(false, false, true), b(false, true, true), b(true, false, true), b(false, true, true, true)];
export const FRAME_SKIP = 4;
export const NO_BUTTONS = b();
