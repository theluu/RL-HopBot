"""Debug: how far does the solver get on a level?"""
import heapq, itertools, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hopbot.engine import Game, TILE
from hopbot.levels import load_level
from hopbot.solver import ORDER, STEP_DIST

lv = load_level(sys.argv[1]); shift = int(sys.argv[2]) if len(sys.argv) > 2 else 0
root = Game(lv, shift); heap = [(0, 0, root, 0)]; seen = {root.state_key()}; tie = itertools.count(1)
best = root; n = 0; deaths = {}
while heap and n < int(sys.argv[3]) if len(sys.argv) > 3 else n < 60000:
    _, _, g, d = heapq.heappop(heap); n += 1
    for a in ORDER:
        c = g.clone(); c.step(a)
        if c.dead:
            deaths[c.x // TILE] = deaths.get(c.x // TILE, 0) + 1; continue
        if c.won: print("WON", d + 1); sys.exit()
        k = c.state_key()
        if k in seen: continue
        seen.add(k)
        if c.x > best.x: best = c
        heapq.heappush(heap, (d + 1 + 3 * (c.flag_x - c.x) / STEP_DIST, next(tie), c, d + 1))
print("best tile", best.x / TILE, "y", best.y / TILE, "frame", best.frame, "expanded", n)
print("deaths by tile", sorted(deaths.items(), key=lambda kv: -kv[1])[:8])
bx = int(best.x // TILE)
for row in lv.grid:
    print("".join(".#^o F~sBv"[t] for t in row[max(0, bx - 10): bx + 20]))
