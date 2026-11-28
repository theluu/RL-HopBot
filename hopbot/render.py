"""Draw a Game as a 256x240 RGB frame. All art is defined here in code (no external assets)."""
import numpy as np

from .engine import ENEMY_H, ENEMY_W, SUB, TILE, Game
from .levels import BRICK, COIN, FLAG, LAVA, SOLID, SPIKE, SPIKE_DOWN, SPRING

VIEW_W, VIEW_H = 256, 240
T = 16

PALETTES = {  # sky, ground top, ground body, ground dark, brick, brick mortar
    1: dict(sky=(191, 233, 217), top=(94, 168, 72), body=(176, 122, 74), dark=(132, 86, 52), brick=(214, 132, 76), mortar=(150, 84, 46)),
    2: dict(sky=(29, 35, 51), top=(110, 128, 156), body=(70, 82, 104), dark=(48, 56, 74), brick=(98, 112, 140), mortar=(56, 64, 84)),
    3: dict(sky=(42, 21, 48), top=(120, 104, 112), body=(88, 74, 84), dark=(60, 50, 58), brick=(140, 64, 64), mortar=(80, 36, 40)),
}

ROBOT = [  # 12 x 14, facing right
    ".....kk.....",
    "......k.....",
    "..kkkkkkkk..",
    ".kttttttttk.",
    ".kttwwwwwwk.",
    ".kttwkwkwwk.",
    ".kttwwwwwwk.",
    ".kttttttttk.",
    "..kkkkkkkk..",
    "..kttttttk..",
    "..kttyyttk..",
    "..kkkkkkkk..",
    "..kk....kk..",
    ".kkk....kkk.",
]
BLOB = [  # 14 x 14
    "....pppppp....",
    "..pppppppppp..",
    ".pppppppppppp.",
    ".ppwwppppwwpp.",
    "pppwkppppwkppp",
    "pppwkppppwkppp",
    "pppppppppppppp",
    "pppppkkkkppppp",
    "pppppppppppppp",
    ".pppppppppppp.",
    ".pppppppppppp.",
    "..pppppppppp..",
    "..pp..pp..pp..",
    "..k...k...k...",
]
COLORS = {"k": (24, 24, 32), "t": (40, 190, 190), "w": (236, 246, 250), "y": (250, 210, 60),
          "p": (156, 82, 200)}


def _sprite(rows):
    h, w = len(rows), len(rows[0])
    rgb = np.zeros((h, w, 3), np.uint8)
    mask = np.zeros((h, w), bool)
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch in COLORS:
                rgb[y, x] = COLORS[ch]
                mask[y, x] = True
    return rgb, mask


ROBOT_SPR = _sprite(ROBOT)
ROBOT_SPR_L = (ROBOT_SPR[0][:, ::-1], ROBOT_SPR[1][:, ::-1])
BLOB_SPR = _sprite(BLOB)


def _tiles(world: int) -> dict:
    p = PALETTES[world]
    sky = np.array(p["sky"], np.uint8)
    t = {}
    g = np.empty((T, T, 3), np.uint8)
    g[:] = p["body"]
    g[::5, ::7] = p["dark"]
    g[2::5, 3::7] = p["dark"]
    t["ground_top"] = g.copy()
    t["ground_top"][:4] = p["top"]
    t["ground"] = g
    b = np.empty((T, T, 3), np.uint8)
    b[:] = p["brick"]
    b[7:9] = b[15:] = p["mortar"]
    b[:8, 7] = b[8:, 15] = p["mortar"]
    t["brick"] = b
    s = np.empty((T, T, 3), np.uint8)
    s[:] = sky
    for y in range(T):
        half = (y + 1) // 2
        s[y, 4 - min(half, 4) + 4: 4 + min(half, 4) + 4] = (200, 204, 214) if y > 1 else sky
        s[y, 0: max(0, half - 4)] = (200, 204, 214) if y > 8 else sky
        s[y, T - max(0, half - 4):] = (200, 204, 214) if y > 8 else sky
    s[T - 2:] = (120, 124, 136)
    t["spike"] = s
    t["spike_down"] = s[::-1].copy()
    c = np.empty((T, T, 3), np.uint8)
    c[:] = sky
    yy, xx = np.mgrid[:T, :T]
    r = (yy - 7.5) ** 2 / 36 + (xx - 7.5) ** 2 / 16
    c[r <= 1] = (250, 200, 40)
    c[(r <= 0.35)] = (255, 236, 140)
    t["coin"] = c
    lv = np.empty((T, T, 3), np.uint8)
    lv[:] = (232, 92, 28)
    lv[(np.sin(xx / 2.5) * 2 + 3).astype(int) > yy] = (255, 170, 40)
    t["lava"] = lv
    sp = np.empty((T, T, 3), np.uint8)
    sp[:] = sky
    sp[0:4] = (220, 50, 60)
    sp[4:14:3, 3:13] = (180, 180, 190)
    sp[5:14:3, 4:12] = (120, 120, 130)
    sp[14:] = (90, 90, 100)
    t["spring"] = sp
    f = np.empty((T, T, 3), np.uint8)
    f[:] = sky
    f[:, 7:9] = (230, 230, 230)
    t["pole"] = f
    return t


_TILE_CACHE: dict[int, dict] = {}


def render(game: Game) -> np.ndarray:
    world = game.level.world
    tiles = _TILE_CACHE.setdefault(world, _tiles(world))
    sky = PALETTES[world]["sky"]
    level_px = game.ncols * T
    bot_px = game.x // SUB
    cam = int(min(max(bot_px - 96, 0), max(0, level_px - VIEW_W)))
    canvas = np.empty((VIEW_H, VIEW_W + T, 3), np.uint8)
    canvas[:] = sky
    first = cam // T
    for ty in range(game.nrows):
        row = game.rows[ty]
        for i in range(VIEW_W // T + 1):
            tx = first + i
            if tx >= game.ncols:
                break
            code = row[tx]
            if code == 0:
                continue
            if code == SOLID:
                above = row_above = game.rows[ty - 1][tx] if ty > 0 else 0
                img = tiles["ground_top"] if above_is_open(above) else tiles["ground"]
            elif code == BRICK:
                img = tiles["brick"]
            elif code == SPIKE:
                img = tiles["spike"]
            elif code == SPIKE_DOWN:
                img = tiles["spike_down"]
            elif code == COIN:
                img = tiles["coin"]
            elif code == LAVA:
                img = tiles["lava"]
            elif code == SPRING:
                img = tiles["spring"]
            elif code == FLAG:
                img = tiles["pole"]
            else:
                continue
            canvas[ty * T:(ty + 1) * T, i * T:(i + 1) * T] = img
    off = first * T
    # flag cloth on the top flag tile
    fx = game.flag_x // TILE
    if first <= fx <= first + VIEW_W // T:
        top = min(ty for ty in range(game.nrows) if game.rows[ty][fx] == FLAG)
        x0 = (fx - first) * T + 9
        canvas[top * T: top * T + 8, x0: x0 + 10] = (230, 60, 80)
    for p in game.platforms:
        x0 = p.x // SUB - off
        _fill(canvas, x0, p.y // SUB, p.w // SUB, 6, (150, 100, 56))
        _fill(canvas, x0, p.y // SUB, p.w // SUB, 2, (196, 148, 92))
    for e in game.enemies:
        if e.alive:
            _blit(canvas, BLOB_SPR, e.x // SUB - off, e.y // SUB)
    if not game.dead or game.frame % 8 < 4:
        spr = ROBOT_SPR if game.vx >= 0 else ROBOT_SPR_L
        _blit(canvas, spr, game.x // SUB - off, game.y // SUB)
    sx = cam - off
    return np.ascontiguousarray(canvas[:, sx: sx + VIEW_W])


def above_is_open(code: int) -> bool:
    return code not in (SOLID, BRICK)


def _fill(canvas, x, y, w, h, color):
    x0, x1 = max(0, x), min(canvas.shape[1], x + w)
    y0, y1 = max(0, y), min(canvas.shape[0], y + h)
    if x0 < x1 and y0 < y1:
        canvas[y0:y1, x0:x1] = color


def _blit(canvas, spr, x, y):
    rgb, mask = spr
    h, w = mask.shape
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(canvas.shape[1], x + w), min(canvas.shape[0], y + h)
    if x0 >= x1 or y0 >= y1:
        return
    sub = canvas[y0:y1, x0:x1]
    m = mask[y0 - y: y1 - y, x0 - x: x1 - x]
    sub[m] = rgb[y0 - y: y1 - y, x0 - x: x1 - x][m]
