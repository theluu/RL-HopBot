"""Export Python engine runs so the TypeScript engine can be checked against them, and the AI's runs for the ghost.

    python scripts/export_parity.py   # -> web/src/game/parity.json, web/src/game/ai-runs.json
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from hopbot.engine import Game  # noqa: E402
from hopbot.levels import LEVEL_IDS, load_level  # noqa: E402
from hopbot.model import DEFAULT_MODEL, Policy, load_policy  # noqa: E402
from hopbot.player import Player  # noqa: E402
from hopbot.solver import solve  # noqa: E402

GAME_DIR = ROOT / "web" / "src" / "game"


def _snap(g: Game) -> list:
    *head, enemies, platforms = g.snapshot()
    return [*head, [list(e) for e in enemies], list(platforms)]


def _replay(level_id: str, actions: list[int]) -> dict:
    g = Game(load_level(level_id))
    snaps = []
    for a in actions:
        g.step(a)
        snaps.append(_snap(g))
    return {"actions": actions, "snaps": snaps}


def ai_actions(level_id: str, policy: Policy) -> list[int]:
    p = Player(level_id, policy=policy, record=False)
    p.reset()
    actions = []
    while True:
        s = p.step()
        actions.append(s.action)
        if s.done:
            break
    p.close()
    return actions


def export_level(level_id: str, policy: Policy) -> dict:
    return {"solver": _replay(level_id, solve(load_level(level_id)) or []),
            "ai": _replay(level_id, ai_actions(level_id, policy))}


def main() -> int:
    policy = load_policy(DEFAULT_MODEL)
    parity, runs = {}, {}
    for lid in LEVEL_IDS:
        parity[lid] = export_level(lid, policy)
        runs[lid] = parity[lid]["ai"]["actions"]
        print(lid, len(parity[lid]["solver"]["actions"]), "solver steps,", len(runs[lid]), "AI steps", flush=True)
    (GAME_DIR / "parity.json").write_text(json.dumps(parity, separators=(",", ":")))
    (GAME_DIR / "ai-runs.json").write_text(json.dumps(runs, separators=(",", ":")))
    return 0


if __name__ == "__main__":
    sys.exit(main())
