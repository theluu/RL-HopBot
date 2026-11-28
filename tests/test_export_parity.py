import torch

from hopbot.engine import Game
from hopbot.levels import load_level
from hopbot.model import Policy
from scripts.export_parity import export_level


def test_export_level_has_a_snapshot_per_action_for_solver_and_ai():
    torch.manual_seed(0)
    out = export_level("1-1", Policy().eval())
    for run in ("solver", "ai"):
        r = out[run]
        assert len(r["actions"]) == len(r["snaps"]) > 0
        g = Game(load_level("1-1"))
        for a in r["actions"]:
            g.step(a)
        assert r["snaps"][-1] == list(_flat(g.snapshot()))
    assert out["solver"]["snaps"][-1][6] is True  # the solver run ends on the flag


def _flat(s):
    *head, enemies, platforms = s
    return [*head, [list(e) for e in enemies], list(platforms)]
