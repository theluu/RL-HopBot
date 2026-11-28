"""Watch or score the trained HopBot agent.

    python play.py 1-1                 # play once, print the result
    python play.py 2-3 --record a.mp4  # save a 60 fps video
    python play.py --all               # score every level (10 shifted starts each)
"""
import argparse
import sys

from hopbot.levels import LEVEL_IDS, load_level
from hopbot.model import DEFAULT_MODEL, load_policy
from hopbot.player import MAX_FLIPS_PER_40, MAX_STALL, MIN_PASSES, Player, evaluate


def play_one(level_id: str, model: str, record: str | None) -> bool:
    p = Player(level_id, model_path=model, record=bool(record))
    first = p.reset()
    frames = [first] if record else []
    steps = 0
    while True:
        s = p.step()
        steps += 1
        frames += s.frames
        if s.done:
            break
    p.close()
    print(f"{level_id}: {s.reason} after {steps} steps, {s.coins} coins, progress {s.progress:.0%}")
    if record:
        import imageio.v3 as iio
        iio.imwrite(record, frames, fps=60, codec="libx264", macro_block_size=1)
        print("saved", record)
    return s.flag_get


def play_all(model: str) -> bool:
    policy = load_policy(model)
    print(f"{'level':6} {'name':16} {'passes':>7} {'start':>6} {'stall':>6} {'flips/40':>9} {'steps':>6}  ok")
    results = []
    for lid in LEVEL_IDS:
        r = evaluate(lid, policy=policy)
        results.append(r)
        print(f"{lid:6} {load_level(lid).name:16} {r.passes:>3}/{r.runs:<3} {'yes' if r.canonical_pass else 'no':>6} "
              f"{r.max_stall:>6} {r.flips_per_40:>9.2f} {r.steps:>6}  {'✓' if r.ok else '✗'}", flush=True)
    n = sum(r.ok for r in results)
    print(f"\n{n}/{len(results)} levels cleared (need ≥{MIN_PASSES}/10 starts, stall ≤{MAX_STALL}, flips ≤{MAX_FLIPS_PER_40}/40 steps)")
    return n == len(results)


def main(argv=None) -> bool:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("level", nargs="?", choices=LEVEL_IDS)
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--record")
    ap.add_argument("--model", default=str(DEFAULT_MODEL))
    a = ap.parse_args(argv)
    if a.all:
        return play_all(a.model)
    if not a.level:
        ap.error("give a level id or --all")
    return play_one(a.level, a.model, a.record)


if __name__ == "__main__":
    sys.exit(0 if main() else 1)
