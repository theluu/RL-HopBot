# Play-yourself Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Browser-playable HopBot (TS engine identical to Python) with an AI ghost race.
**Spec:** docs/superpowers/specs/2026-11-28-play-yourself-design.md

## Global Constraints
- TS engine must match Python snapshot-for-snapshot on all 8 levels (solver paths + AI runs).
- Works on GitHub Pages (no server). Keys: arrows/WASD, Space jump, Shift run, R restart, Esc quit; touch buttons on mobile.

## Review Focus
1. Python `//` vs JS division on negative numbers → use a floorDiv helper everywhere.
2. Tab hidden / slow frame → fixed-timestep loop must not run hundreds of catch-up frames (cap 5 per animation frame).
3. Key held while window loses focus → release all keys on blur.
4. Space/arrow keys scrolling the page while playing → preventDefault only while the game canvas is active.
5. Ghost finishing before the player (or player dying) → ghost stays at flag, timer keeps the player's time only.

### Task 1: TS engine + parity
Files: `scripts/export_parity.py`, `web/src/game/{levels,engine,actions}.ts`, `web/src/game/parity.json`, `web/src/game/ai-runs.json`, `web/src/game/engine.test.ts`, `web/vite.config.ts` (fs.allow ..), `tests/test_export_parity.py`.
- [ ] Python test: export produces 8 levels × {solver, ai} with one snapshot per action. RED→GREEN.
- [ ] Vitest: parse levels like Python (start/enemies/platforms), and parity for every level/run. RED→GREEN. Commit.

### Task 2: Renderer, input, play UI, ghost race
Files: `web/src/game/{render,input,race}.ts` + tests, `web/src/components/PlayYourself.tsx`, GamePlayer tabs, styles.
- [ ] Vitest: keys→Buttons, blur releases keys; race result text (faster/slower than AI, deaths); best-time storage. RED→GREEN.
- [ ] Playwright: play 1-1 with real key presses (hold right + jumps) reaches a result; 390px touch buttons visible. Commit.

### Task 3: Ship
- [ ] `make static` runs export_parity; README section; full pytest + vitest; push main + gh-pages after user OK.
