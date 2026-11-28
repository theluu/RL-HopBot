"""ASCII level files -> Level objects.

Characters: '.' or ' ' empty, '#' ground, 'B' brick, '^' floor spike, 'v' ceiling spike,
'o' coin, 'F' flag, '~' lava, 's' spring, 'e' walking enemy, '=' moving platform
(a run of '=' is one platform), 'P' start. Lines starting with ';' are metadata:
';name <text>', ';time <steps>'.
"""
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

EMPTY, SOLID, SPIKE, COIN, FLAG, LAVA, SPRING, BRICK, SPIKE_DOWN = range(9)
SOLIDS = frozenset({SOLID, SPRING, BRICK})
HAZARDS = frozenset({SPIKE, SPIKE_DOWN, LAVA})

CHARS = {".": EMPTY, " ": EMPTY, "#": SOLID, "B": BRICK, "^": SPIKE, "v": SPIKE_DOWN,
         "o": COIN, "F": FLAG, "~": LAVA, "s": SPRING}
ENTITY_CHARS = {"e", "=", "P"}

LEVELS_DIR = Path(__file__).resolve().parents[1] / "levels"
LEVEL_IDS = ["1-1", "1-2", "1-3", "2-1", "2-2", "2-3", "3-1", "3-2"]
WORLD_NAMES = {1: "Đồng cỏ", 2: "Hang", 3: "Lâu đài"}
HEIGHT = 15


@dataclass
class Level:
    id: str
    name: str
    grid: np.ndarray  # (H, W) uint8 tile codes
    start: tuple[int, int]  # (tx, ty) of 'P'
    enemies: list[tuple[int, int]] = field(default_factory=list)
    platforms: list[tuple[int, int, int]] = field(default_factory=list)  # (tx, ty, width)
    time_limit_steps: int = 0

    @property
    def world(self) -> int:
        return int(self.id.split("-")[0])

    @property
    def stage(self) -> int:
        return int(self.id.split("-")[1])

    @property
    def width(self) -> int:
        return self.grid.shape[1]


def parse_level(text: str, level_id: str) -> Level:
    meta, rows = {}, []
    for line in text.splitlines():
        if line.startswith(";"):
            key, _, val = line[1:].partition(" ")
            meta[key] = val.strip()
        elif line.strip() or rows:
            rows.append(line.rstrip("\n"))
    while rows and not rows[-1].strip():
        rows.pop()
    w = max(len(r) for r in rows)
    grid = np.zeros((len(rows), w), np.uint8)
    start, enemies, platforms = None, [], []
    for ty, row in enumerate(rows):
        row = row.ljust(w, ".")
        tx = 0
        while tx < w:
            ch = row[tx]
            if ch == "P":
                start = (tx, ty)
            elif ch == "e":
                enemies.append((tx, ty))
            elif ch == "=":
                run = tx
                while run < w and row[run] == "=":
                    run += 1
                platforms.append((tx, ty, run - tx))
                tx = run
                continue
            elif ch in CHARS:
                grid[ty, tx] = CHARS[ch]
            else:
                raise ValueError(f"level {level_id}: unknown tile {ch!r} at ({tx}, {ty})")
            tx += 1
    if start is None:
        raise ValueError(f"level {level_id}: no start 'P'")
    if not (grid == FLAG).any():
        raise ValueError(f"level {level_id}: no flag 'F'")
    return Level(level_id, meta.get("name", level_id), grid, start, enemies, platforms,
                 int(meta.get("time", w * 8)))


def load_level(level_id: str, levels_dir: Path = LEVELS_DIR) -> Level:
    lv = parse_level((levels_dir / f"{level_id}.txt").read_text(encoding="utf-8"), level_id)
    if lv.grid.shape[0] != HEIGHT:
        raise ValueError(f"level {level_id}: must be {HEIGHT} rows, got {lv.grid.shape[0]}")
    return lv
