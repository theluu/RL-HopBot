"""Measure engine speed: agent steps per second on one core."""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hopbot.engine import Game  # noqa: E402
from hopbot.levels import parse_level  # noqa: E402

rows = ["." * 200] * 11 + ["P" + "...e....o" * 22, "#" * 200, "#" * 200, "#" * 199 + "F"]
lv = parse_level("\n".join(rows), "1-1")
g, n, t = Game(lv), 0, time.perf_counter()
while n < 20000:
    g.step(n % 7)
    n += 1
    if g.done:
        g = Game(lv)
dt = time.perf_counter() - t
print(f"{n / dt:.0f} steps/s")
