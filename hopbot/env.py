"""Gymnasium environment: the agent sees a grid of 8 px cells around the bot."""
import gymnasium as gym
import numpy as np
from gymnasium import spaces

from .actions import ACTIONS, FRAME_SKIP, NUM_ACTIONS
from .engine import MAX_FALL, RUN_MAX, TILE, Game
from .levels import BRICK, COIN, FLAG, LAVA, LEVEL_IDS, SOLID, SPIKE, SPIKE_DOWN, SPRING, load_level
from .render import render

CELL = TILE // 2  # 8 px
ROWS, COLS = 24, 40
BEHIND, ABOVE = 8, 12  # cells
CHANNELS = 7  # solid, hazard, enemy, platform, coin, spring, flag
PAD = 48  # cells of padding around the level map

LUT = np.zeros((16, CHANNELS), np.float32)
LUT[SOLID, 0] = LUT[BRICK, 0] = 1
LUT[SPIKE, 1] = LUT[SPIKE_DOWN, 1] = LUT[LAVA, 1] = 1
LUT[COIN, 4] = 1
LUT[SPRING, 5] = LUT[SPRING, 0] = 1
LUT[FLAG, 6] = 1
WALL = 15  # padding code for the walls left/right of the level
LUT[WALL, 0] = 1

DIRECTION = {name: (1 if "RIGHT" in name else -1 if "LEFT" in name else 0) for name, _ in ACTIONS}

R_PROGRESS, R_COIN, R_FLAG, R_DEATH, R_STEP, R_FLIP = 100.0, 1.0, 50.0, -10.0, -0.01, -0.05
STALL_LIMIT = 80  # steps without new progress before the episode ends as a failure


class HopBotEnv(gym.Env):
    metadata = {"render_modes": ["rgb_array"]}

    def __init__(self, level_ids=None, jitter=True, record=False, seed=None, stall_limit=STALL_LIMIT):
        self.stall_limit = stall_limit
        self.level_ids = list(level_ids or LEVEL_IDS)
        self.levels = {i: load_level(i) for i in LEVEL_IDS}
        self.jitter, self.record = jitter, record
        self.observation_space = spaces.Dict({
            "grid": spaces.Box(0.0, 1.0, (CHANNELS, ROWS, COLS), np.float32),
            "vec": spaces.Box(-1.0, 1.0, (6,), np.float32),
        })
        self.action_space = spaces.Discrete(NUM_ACTIONS)
        self.game: Game | None = None
        if seed is not None:
            self.reset(seed=seed)

    def set_levels(self, level_ids):
        self.level_ids = list(level_ids)

    # ---- observation -----------------------------------------------------
    def _tile_map(self) -> np.ndarray:
        g = self.game
        key = (id(g), g.coins)  # tiles only change when a coin is collected
        if getattr(self, "_cmap_key", None) == key:
            return self._cmap
        self._cmap_key = key
        self._cmap = self._build_map()
        return self._cmap

    def _build_map(self) -> np.ndarray:
        g = self.game
        tiles = np.frombuffer(b"".join(g.rows), np.uint8).reshape(g.nrows, g.ncols)
        cells = tiles.repeat(2, 0).repeat(2, 1)
        out = np.zeros((cells.shape[0] + 2 * PAD, cells.shape[1] + 2 * PAD), np.uint8)
        out[:, :PAD] = WALL
        out[:, PAD + cells.shape[1]:] = WALL
        out[PAD:PAD + cells.shape[0], PAD:PAD + cells.shape[1]] = cells
        return out

    def _obs(self) -> dict:
        g = self.game
        cx, cy = (g.x + g.W // 2) // CELL, (g.y + g.H // 2) // CELL
        x0, y0 = cx - BEHIND, cy - ABOVE
        cmap = self._tile_map()
        ys = np.clip(np.arange(y0, y0 + ROWS) + PAD, 0, cmap.shape[0] - 1)
        xs = np.clip(np.arange(x0, x0 + COLS) + PAD, 0, cmap.shape[1] - 1)
        win = cmap[np.ix_(ys, xs)]
        grid = LUT[win].transpose(2, 0, 1).copy()
        for e in g.enemies:
            if e.alive:
                self._mark(grid, 2, e.x, e.y, 14 * 16, 14 * 16, x0, y0)
        for p in g.platforms:
            self._mark(grid, 3, p.x, p.y, p.w, CELL, x0, y0)
        vec = np.array([
            g.vx / RUN_MAX, g.vy / MAX_FALL, 1.0 if g.on_ground else 0.0,
            1.0 - self.steps / self.time_limit,
            (g.x % TILE) / TILE, (g.y % TILE) / TILE,
        ], np.float32)
        return {"grid": grid, "vec": np.clip(vec, -1, 1)}

    @staticmethod
    def _mark(grid, ch, x, y, w, h, x0, y0):
        c0, c1 = max(0, x // CELL - x0), min(COLS, (x + w - 1) // CELL - x0 + 1)
        r0, r1 = max(0, y // CELL - y0), min(ROWS, (y + h - 1) // CELL - y0 + 1)
        if c0 < c1 and r0 < r1:
            grid[ch, r0:r1, c0:c1] = 1.0

    def _info(self) -> dict:
        g = self.game
        return {"level": self.level.id, "x": g.x / TILE, "progress": g.max_progress, "coins": g.coins,
                "flag_get": g.won, "dead": g.dead, "steps": self.steps, "stalled": self.stall >= self.stall_limit}

    # ---- gym API ---------------------------------------------------------
    def reset(self, *, seed=None, options=None):
        super().reset(seed=seed)
        options = options or {}
        lid = options.get("level") or self.level_ids[int(self.np_random.integers(len(self.level_ids)))]
        self.level = self.levels[lid]
        shift = options.get("shift", int(self.np_random.integers(3)) if self.jitter else 0)
        wait = options.get("wait", int(self.np_random.integers(31)) if self.jitter else 0)
        self.game = Game(self.level, start_shift_tiles=shift)
        for _ in range(wait):
            self.game.tick(ACTIONS[0][1])
        self.time_limit = self.level.time_limit_steps
        self.steps = 0
        self.stall = 0
        self.last_dir = 0
        info = self._info()
        if self.record:
            info["frames"] = [render(self.game)]
        return self._obs(), info

    def step(self, action):
        g = self.game
        name, buttons = ACTIONS[int(action)]
        before_p, before_c = g.max_progress, g.coins
        frames = []
        for _ in range(FRAME_SKIP):
            g.tick(buttons)
            if self.record:
                frames.append(render(g))
            if g.done:
                break
        self.steps += 1
        self.stall = 0 if g.max_progress > before_p else self.stall + 1
        r = R_STEP + R_PROGRESS * (g.max_progress - before_p) + R_COIN * (g.coins - before_c)
        d = DIRECTION[name]
        if d:
            if self.last_dir and d != self.last_dir:
                r += R_FLIP
            self.last_dir = d
        if g.won:
            r += R_FLAG
        stalled = self.stall >= self.stall_limit
        if g.dead or (stalled and not g.won):
            r += R_DEATH
        terminated = g.done or stalled
        truncated = not terminated and self.steps >= self.time_limit
        info = self._info()
        if self.record:
            info["frames"] = frames
        return self._obs(), float(r), terminated, truncated, info

    def render(self):
        return render(self.game)
