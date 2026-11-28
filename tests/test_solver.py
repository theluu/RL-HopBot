import pytest

from hopbot.engine import Game
from hopbot.levels import LEVEL_IDS, load_level
from hopbot.solver import obstacle_report, solve
from tests.helpers import flat, make_level

WORLD_FLOOR = {
    1: {"max_pit": 3, "mechanics": {"pit", "enemy"}},
    2: {"max_pit": 4, "mechanics": {"pit", "enemy", "low_ceiling", "ceiling_spike", "platform"}},
    3: {"max_pit": 5, "mechanics": {"pit", "enemy", "lava", "spring"}},
}


def replay(level, actions, shift=0) -> Game:
    g = Game(level, start_shift_tiles=shift)
    for a in actions:
        g.step(a)
    return g


def pit(width: int):
    floor = "#" * 10 + "." * width + "#" * 10
    return flat(["P" + "." * (len(floor) - 2) + "F"], width=len(floor), floor=floor)


def test_solves_a_small_level():
    lv = pit(4)
    path = solve(lv)
    assert path is not None and replay(lv, path).won


def test_impossible_level_returns_none():
    assert solve(pit(8), max_nodes=20_000) is None


def test_obstacle_report_counts():
    top = "#" * 10 + "..." + "#" * 5 + "...." + "#" * 10
    bottom = "#" * 10 + "..." + "#" * 5 + "~~~~" + "#" * 10
    lv = make_level(["P....e...^^..........s.....F", top, bottom], width=len(top))
    rep = obstacle_report(lv)
    assert rep["widest_pit"] == 4
    assert rep["lethal"] == 4  # 2 pits + 1 spike run + 1 enemy
    assert {"pit", "lava", "spike", "enemy", "spring"} <= rep["mechanics"]


@pytest.mark.parametrize("level_id", LEVEL_IDS)
@pytest.mark.parametrize("shift", [0, 1, 2])
def test_every_level_is_solvable_with_agent_controls(level_id, shift):
    lv = load_level(level_id)
    path = solve(lv, start_shift_tiles=shift)
    assert path is not None, f"{level_id} shift {shift}: no solution"
    g = replay(lv, path, shift)
    assert g.won and len(path) <= lv.time_limit_steps


@pytest.mark.parametrize("level_id", LEVEL_IDS)
def test_every_level_meets_its_difficulty_floor(level_id):
    lv = load_level(level_id)
    rep = obstacle_report(lv)
    assert rep["lethal"] >= 6
    assert rep["widest_pit"] <= WORLD_FLOOR[lv.world]["max_pit"]


@pytest.mark.parametrize("world", [1, 2, 3])
def test_each_world_uses_its_mechanics_and_widest_pit(world):
    reps = [obstacle_report(load_level(i)) for i in LEVEL_IDS if i.startswith(f"{world}-")]
    assert WORLD_FLOOR[world]["mechanics"] <= set().union(*(r["mechanics"] for r in reps))
    assert max(r["widest_pit"] for r in reps) == WORLD_FLOOR[world]["max_pit"]
