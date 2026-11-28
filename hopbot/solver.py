"""Search for a winning action sequence using only the agent's controls, and measure level difficulty."""
import heapq
import itertools

from .actions import NUM_ACTIONS
from .engine import PLATFORM_RANGE, TILE, Game
from .levels import HAZARDS, LAVA, SOLIDS, SPIKE, SPIKE_DOWN, SPRING, Level

ORDER = [6, 4, 2, 0, 3, 5, 1]  # try forward moves first
STEP_DIST = 160  # units per agent step at full run speed


def solve(level: Level, start_shift_tiles: int = 0, max_nodes: int = 200_000, weight: float = 3.0) -> list[int] | None:
    """Weighted best-first search over Game states; returns actions that reach the flag, or None."""
    root = Game(level, start_shift_tiles)
    nodes = [(root, -1, -1, 0)]  # (game, parent index, action, depth)
    tie = itertools.count()
    heap = [(0.0, next(tie), 0)]
    seen = {root.state_key()}
    expanded = 0
    while heap and expanded < max_nodes:
        _, _, i = heapq.heappop(heap)
        g, _, _, depth = nodes[i]
        expanded += 1
        for a in ORDER:
            c = g.clone()
            c.step(a)
            if c.dead or depth + 1 > level.time_limit_steps:
                continue
            nodes.append((c, i, a, depth + 1))
            if c.won:
                return _path(nodes, len(nodes) - 1)
            k = c.state_key()
            if k in seen:
                nodes.pop()
                continue
            seen.add(k)
            f = depth + 1 + weight * (c.flag_x - c.x) / STEP_DIST
            heapq.heappush(heap, (f, next(tie), len(nodes) - 1))
    return None


def _path(nodes, i) -> list[int]:
    out = []
    while nodes[i][1] >= 0:
        out.append(nodes[i][2])
        i = nodes[i][1]
    return out[::-1]


def _runs(flags) -> list[int]:
    return [len(list(grp)) for v, grp in itertools.groupby(flags) if v]


def obstacle_report(level: Level) -> dict:
    """Count lethal obstacles, the widest plain pit and which mechanics a level uses."""
    grid = level.grid
    h, w = grid.shape
    covered = [False] * w
    for px, _, pw in level.platforms:
        for tx in range(px, min(w, px + pw + PLATFORM_RANGE // TILE)):
            covered[tx] = True
    bottom = grid[h - 1]
    pit_cols = [int(bottom[tx]) not in SOLIDS for tx in range(w)]
    plain_pits = _runs([p and not c for p, c in zip(pit_cols, covered)])
    pits = _runs(pit_cols)
    hazard_runs = 0
    for ty in range(h - 1):  # bottom-row lava is already counted as a pit
        hazard_runs += len(_runs([int(t) in HAZARDS for t in grid[ty]]))
    mechanics = set()
    if pits:
        mechanics.add("pit")
    if level.enemies:
        mechanics.add("enemy")
    if level.platforms:
        mechanics.add("platform")
    for code, name in ((SPIKE, "spike"), (SPIKE_DOWN, "ceiling_spike"), (LAVA, "lava"), (SPRING, "spring")):
        if (grid == code).any():
            mechanics.add(name)
    low = []
    for tx in range(w):
        col = [int(t) in SOLIDS for t in grid[:, tx]]
        f = h
        while f > 0 and col[f - 1]:
            f -= 1
        c = next((r for r in range(f - 1, -1, -1) if col[r]), None)
        low.append(f < h and c is not None and f - c - 1 <= 3)
    if any(r >= 4 for r in _runs(low)):
        mechanics.add("low_ceiling")
    return {"lethal": len(pits) + hazard_runs + len(level.enemies),
            "widest_pit": max(plain_pits, default=0), "mechanics": mechanics}
