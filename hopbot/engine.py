"""Deterministic HopBot engine: integer fixed-point physics at 60 frames per second.

Units: 1 pixel = 16 units, 1 tile = 16 px = 256 units. Positions are top-left corners.
"""
from __future__ import annotations

from .actions import ACTIONS, FRAME_SKIP, Buttons
from .levels import COIN, EMPTY, FLAG, HAZARDS, SOLIDS, SPRING, Level

SUB = 16
TILE = 16 * SUB

WALK_MAX = 24        # 1.5 px/frame
RUN_MAX = 40         # 2.5 px/frame
ACCEL = 3
FRICTION = 4
AIR_FRICTION = 1
JUMP_V = 78
G_HOLD = 3           # gravity while rising with jump held
G_FALL = 11
MAX_FALL = 96        # < 1 tile per frame, so no tunnelling
COYOTE = 5           # frames after leaving a ledge that a jump still works
SPRING_V = 104
STOMP_V = 64
STOMP_MARGIN = 8 * SUB
HAZARD_INSET = 3 * SUB

ENEMY_W = ENEMY_H = 14 * SUB
ENEMY_SPEED = 8
PLATFORM_RANGE = 3 * TILE
PLATFORM_PERIOD = 180


class Enemy:
    __slots__ = ("x", "y", "dir", "alive")

    def __init__(self, x, y, d=-1, alive=True):
        self.x, self.y, self.dir, self.alive = x, y, d, alive

    def copy(self):
        return Enemy(self.x, self.y, self.dir, self.alive)


class Platform:
    __slots__ = ("x0", "x", "y", "w")

    def __init__(self, x0, y, w):
        self.x0, self.x, self.y, self.w = x0, x0, y, w

    def at(self, frame: int) -> int:
        half = PLATFORM_PERIOD // 2
        t = frame % PLATFORM_PERIOD
        off = t if t <= half else PLATFORM_PERIOD - t
        return self.x0 + PLATFORM_RANGE * off // half


class Game:
    W = 12 * SUB
    H = 14 * SUB

    def __init__(self, level: Level, start_shift_tiles: int = 0, _blank: bool = False):
        if _blank:
            return
        self.level = level
        self.rows = [bytearray(r.tobytes()) for r in level.grid]
        self._own_rows = True  # clones share rows until one of them collects a coin
        self.nrows, self.ncols = level.grid.shape
        flags = [tx for ty in range(self.nrows) for tx in range(self.ncols) if self.rows[ty][tx] == FLAG]
        self.flag_x = min(flags) * TILE
        tx, ty = level.start
        self.x = (tx + start_shift_tiles) * TILE + (TILE - self.W) // 2
        self.y = (ty + 1) * TILE - self.H
        while self._overlaps_solid(self.x, self.y) and self.y > 0:
            self.y -= TILE
        self.start_x = self.x
        self.vx = self.vy = 0
        self.on_ground = False
        self.coyote = 0
        self.boost = False
        self.riding: int | None = None
        self.dead = self.won = False
        self.coins = 0
        self.frame = 0
        self.max_progress = 0.0
        self.enemies = [Enemy(ex * TILE + (TILE - ENEMY_W) // 2, (ey + 1) * TILE - ENEMY_H) for ex, ey in level.enemies]
        self.platforms = [Platform(px * TILE, py * TILE, w * TILE) for px, py, w in level.platforms]

    # ---- helpers -------------------------------------------------------
    def tile(self, tx: int, ty: int) -> int:
        if tx < 0 or tx >= self.ncols:
            return 1  # solid walls at both ends
        if ty < 0 or ty >= self.nrows:
            return EMPTY
        return self.rows[ty][tx]

    def _overlaps_solid(self, x, y) -> bool:
        for ty in range(y // TILE, (y + self.H - 1) // TILE + 1):
            for tx in range(x // TILE, (x + self.W - 1) // TILE + 1):
                if self.tile(tx, ty) in SOLIDS:
                    return True
        return False

    @property
    def done(self) -> bool:
        return self.dead or self.won

    @property
    def progress(self) -> float:
        span = max(1, self.flag_x - self.start_x)
        return min(1.0, max(0.0, (self.x - self.start_x) / span))

    # ---- simulation ----------------------------------------------------
    def step(self, action: int) -> None:
        b = ACTIONS[action][1]
        for _ in range(FRAME_SKIP):
            if self.done:
                return
            self.tick(b)

    def tick(self, b: Buttons) -> None:
        if self.done:
            return
        self.frame += 1
        # platforms move first and carry their rider
        carry = 0
        for i, p in enumerate(self.platforms):
            nx = p.at(self.frame)
            if i == self.riding:
                carry = nx - p.x
            p.x = nx
        # horizontal input
        d = (1 if b.right else 0) - (1 if b.left else 0)
        top = RUN_MAX if b.run else WALK_MAX
        if d:
            target = d * top
            if self.vx < target:
                self.vx = min(self.vx + ACCEL, target)
            elif self.vx > target:
                self.vx = max(self.vx - ACCEL, target)
        else:
            f = FRICTION if self.on_ground else AIR_FRICTION
            self.vx = max(self.vx - f, 0) if self.vx > 0 else min(self.vx + f, 0)
        # jump
        if b.jump and self.vy >= 0 and (self.on_ground or self.coyote > 0):
            self.vy = -JUMP_V
            self.on_ground = False
            self.coyote = 0
            self.riding = None
        # gravity
        if self.vy < 0 and (b.jump or self.boost):
            self.vy += G_HOLD
        else:
            self.vy += G_FALL
        if self.vy >= 0:
            self.boost = False
        self.vy = min(self.vy, MAX_FALL)
        self._move_x(self.vx + carry)
        self._move_y()
        if self.on_ground:
            self.coyote = COYOTE
        elif self.coyote > 0:
            self.coyote -= 1
        self._touch_tiles()
        if self.y >= self.nrows * TILE:
            self.dead = True
        self._enemies()
        p = self.progress
        if p > self.max_progress:
            self.max_progress = p

    def _move_x(self, dx: int) -> None:
        if not dx:
            return
        self.x += dx
        top, bot = self.y // TILE, (self.y + self.H - 1) // TILE
        if dx > 0:
            cx = (self.x + self.W - 1) // TILE
            if any(self.tile(cx, ty) in SOLIDS for ty in range(top, bot + 1)):
                self.x = cx * TILE - self.W
                self.vx = 0
        else:
            cx = self.x // TILE
            if any(self.tile(cx, ty) in SOLIDS for ty in range(top, bot + 1)):
                self.x = (cx + 1) * TILE
                self.vx = 0

    def _move_y(self) -> None:
        prev_bottom = self.y + self.H
        self.y += self.vy
        self.on_ground = False
        left, right = self.x // TILE, (self.x + self.W - 1) // TILE
        if self.vy > 0:
            ry = (self.y + self.H - 1) // TILE
            hit = [self.tile(tx, ry) for tx in range(left, right + 1)]
            if any(t in SOLIDS for t in hit):
                self.y = ry * TILE - self.H
                self.riding = None
                if SPRING in hit:
                    self.vy = -SPRING_V
                    self.boost = True
                else:
                    self.vy = 0
                    self.on_ground = True
                return
            for i, p in enumerate(self.platforms):
                if prev_bottom <= p.y <= self.y + self.H and self.x + self.W > p.x and self.x < p.x + p.w:
                    self.y = p.y - self.H
                    self.vy = 0
                    self.on_ground = True
                    self.riding = i
                    return
            self.riding = None
        elif self.vy < 0:
            ry = self.y // TILE
            if any(self.tile(tx, ry) in SOLIDS for tx in range(left, right + 1)):
                self.y = (ry + 1) * TILE
                self.vy = 0
                self.boost = False

    def _touch_tiles(self) -> None:
        x0, y0 = self.x + HAZARD_INSET, self.y + HAZARD_INSET
        x1, y1 = self.x + self.W - 1 - HAZARD_INSET, self.y + self.H - 1 - HAZARD_INSET
        for ty in range(self.y // TILE, (self.y + self.H - 1) // TILE + 1):
            if ty < 0 or ty >= self.nrows:
                continue
            row = self.rows[ty]
            for tx in range(self.x // TILE, (self.x + self.W - 1) // TILE + 1):
                if tx < 0 or tx >= self.ncols:
                    continue
                t = row[tx]
                if t == EMPTY:
                    continue
                if t == COIN:
                    if not self._own_rows:
                        self.rows = [bytearray(r) for r in self.rows]
                        self._own_rows = True
                        row = self.rows[ty]
                    row[tx] = EMPTY
                    self.coins += 1
                elif t == FLAG:
                    self.won = True
                elif t in HAZARDS and x1 >= tx * TILE and x0 < (tx + 1) * TILE and y1 >= ty * TILE and y0 < (ty + 1) * TILE:
                    self.dead = True
                    return

    def _enemies(self) -> None:
        for e in self.enemies:
            if not e.alive:
                continue
            nx = e.x + e.dir * ENEMY_SPEED
            ahead = (nx + ENEMY_W - 1) // TILE if e.dir > 0 else nx // TILE
            row = (e.y + ENEMY_H - 1) // TILE
            if self.tile(ahead, row) in SOLIDS or self.tile(ahead, row) in HAZARDS or self.tile(ahead, row + 1) not in SOLIDS:
                e.dir = -e.dir
            else:
                e.x = nx
            if self.done:
                continue
            if self.x < e.x + ENEMY_W and self.x + self.W > e.x and self.y < e.y + ENEMY_H and self.y + self.H > e.y:
                if self.vy > 0 and self.y + self.H - e.y <= STOMP_MARGIN:
                    e.alive = False
                    self.vy = -STOMP_V
                    self.on_ground = False
                else:
                    self.dead = True

    # ---- copying -------------------------------------------------------
    def clone(self) -> Game:
        g = Game(self.level, _blank=True)
        g.__dict__.update(self.__dict__)
        self._own_rows = g._own_rows = False
        g.enemies = [e.copy() for e in self.enemies]
        g.platforms = [Platform(p.x0, p.y, p.w) for p in self.platforms]
        for gp, sp in zip(g.platforms, self.platforms):
            gp.x = sp.x
        return g

    def snapshot(self) -> tuple:
        return (self.x, self.y, self.vx, self.vy, self.on_ground, self.dead, self.won, self.coins, self.frame,
                tuple((e.x, e.dir, e.alive) for e in self.enemies), tuple(p.x for p in self.platforms))

    def state_key(self) -> tuple:
        """Coarse state for search de-duplication."""
        return (self.x // 32, self.y // 64, self.vx // 8, self.vy // 24, self.on_ground,
                tuple(e.x // 128 if e.alive else -1 for e in self.enemies),
                (self.frame // 16) % (PLATFORM_PERIOD // 16 + 1) if self.platforms else 0)
