"""Record every level (the AI's actions + what it was thinking at each step) for the static web demo.

The browser replays the actions with its own copy of the engine, so no video is needed.

    python scripts/build_static.py            # -> web/public/static-data/
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from hopbot.levels import LEVEL_IDS  # noqa: E402
from hopbot.model import DEFAULT_MODEL, load_policy  # noqa: E402
from hopbot.player import Player  # noqa: E402
from server.app import level_info  # noqa: E402

OUT_DIR = ROOT / "web" / "public" / "static-data"
FPS = 60
FRAMES_PER_STEP = 4


def build_level(level_id: str, out_dir: Path, model_path: Path | str = DEFAULT_MODEL, max_steps: int = 5000,
                policy=None) -> dict:
    out_dir.mkdir(parents=True, exist_ok=True)
    w, s = level_id.split("-")
    player = Player(level_id, policy=policy or load_policy(model_path), record=False)
    player.reset()
    steps, r = [], None
    try:
        for i in range(max_steps):
            r = player.step()
            steps.append({"t": i * FRAMES_PER_STEP, "action": r.action, "action_name": r.action_name,
                          "probs": [round(p, 4) for p in r.probs], "value": round(r.value, 4), "coins": r.coins,
                          "x": round(r.x, 3), "progress": round(r.progress, 4), "flag_get": r.flag_get})
            if r.done:
                break
    finally:
        player.close()
    (out_dir / f"{w}_{s}.json").write_text(json.dumps({"fps": FPS, "steps": steps}, separators=(",", ":")))
    return {"id": level_id, "flag_get": bool(r and r.flag_get), "steps": len(steps), "reason": r and r.reason,
            "progress": steps[-1]["progress"] if steps else 0.0}


def write_level_list(out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "levels.json").write_text(json.dumps([level_info(i) for i in LEVEL_IDS], ensure_ascii=False, indent=1))


def main() -> int:
    policy = load_policy(DEFAULT_MODEL)
    for old in OUT_DIR.glob("*.mp4"):
        old.unlink()
    failed = []
    for lid in LEVEL_IDS:
        info = build_level(lid, OUT_DIR, policy=policy)
        print(f"{lid:<5} {info['reason']:<8} {info['steps']} steps", flush=True)
        if not info["flag_get"]:
            failed.append(lid)
    write_level_list(OUT_DIR)
    print(f"wrote {OUT_DIR}")
    if failed:
        print(f"levels not cleared: {', '.join(failed)}", file=sys.stderr)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
