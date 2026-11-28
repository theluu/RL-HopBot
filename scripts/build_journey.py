"""Turn the training log and model snapshots into the "Hành trình học" (learning journey) data.

    python scripts/build_journey.py      # -> web/public/static-data/journey.json + journey_*.mp4
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from hopbot.model import DEFAULT_MODEL, load_policy  # noqa: E402
from scripts.build_static import OUT_DIR, build_level  # noqa: E402

LOG_DIR = ROOT / "runs" / "main"
SNAP_DIR = ROOT / "runs" / "snapshots"
CLIP_LEVEL = "3-2"
CLIP_STEPS = 900
CLIP_MINUTES = [45, 55, 65]  # 3-2 opens at ~42 min; these show it going from clumsy to clean


def read_scalars(log_dir: Path) -> dict[str, list[tuple[float, int, float]]]:
    from tensorboard.backend.event_processing.event_accumulator import EventAccumulator
    acc = EventAccumulator(str(log_dir), size_guidance={"scalars": 0})
    acc.Reload()
    return {tag: [(e.wall_time, e.step, e.value) for e in acc.Scalars(tag)] for tag in acc.Tags()["scalars"]}


def _down(points: list, max_points: int) -> list:
    if len(points) <= max_points:
        return points
    stride = len(points) / max_points
    out = [points[int(i * stride)] for i in range(max_points)]
    return out + [points[-1]]


def journey(scalars: dict, max_points: int = 120) -> dict:
    """Minutes since the first logged value; pass-rate series per level, greedy clears and unlock times."""
    t0 = min(p[0] for pts in scalars.values() for p in pts)
    m = lambda t: round((t - t0) / 60, 2)  # noqa: E731
    levels, unlock = {}, {}
    for tag, pts in sorted(scalars.items()):
        if tag.startswith("pass/"):
            lid = tag.split("/", 1)[1]
            levels[lid] = _down([[m(t), round(v, 3)] for t, _, v in pts], max_points)
            unlock[lid] = m(pts[0][0])
    greedy = [[m(t), round(v)] for t, _, v in scalars.get("greedy/cleared", [])]
    end = max(p[0] for pts in scalars.values() for p in pts)
    return {"minutes": m(end), "greedy": greedy, "levels": levels, "unlock": unlock, "t0": t0}


def snapshot_minute(path: Path) -> int | None:
    m = re.fullmatch(r"hopbot-m(\d+)\.pt", path.name)
    return int(m.group(1)) if m else None


def pick_snapshots(snaps: list[tuple[float, str]], minutes: list[float]) -> list[tuple[float, str]]:
    """The snapshot nearest each wanted minute (no duplicates, in time order)."""
    picked = {min(snaps, key=lambda s: abs(s[0] - m)) for m in minutes} if snaps else set()
    return sorted(picked)


def main() -> int:
    if not LOG_DIR.exists():
        print(f"no training log in {LOG_DIR}; skipping the learning journey (train with: make train)")
        return 0
    j = journey(read_scalars(LOG_DIR))
    j.pop("t0")
    snaps = sorted((m, str(p)) for p in SNAP_DIR.glob("hopbot-m*.pt") if (m := snapshot_minute(p)) is not None)
    picked = pick_snapshots(snaps, CLIP_MINUTES) + [(j["minutes"], str(DEFAULT_MODEL))]
    clips = []
    for i, (minute, path) in enumerate(picked):
        info = build_level(CLIP_LEVEL, OUT_DIR, policy=load_policy(path), max_steps=CLIP_STEPS, stem=f"journey_{i}")
        clips.append({"minute": round(minute), "file": f"journey_{i}.mp4", "level": CLIP_LEVEL,
                      "reason": info["reason"], "progress": info["progress"]})
        print(f"minute {minute:5.1f}: {info['reason']} at {info['progress']:.0%}", flush=True)
    j["clips"] = clips
    (OUT_DIR / "journey.json").write_text(json.dumps(j, separators=(",", ":")))
    print("wrote", OUT_DIR / "journey.json")
    return 0


if __name__ == "__main__":
    sys.exit(main())
