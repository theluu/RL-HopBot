import random

from hopbot.actions import ACTIONS, NUM_ACTIONS
from hopbot.engine import Game, TILE
from tests.helpers import flat, make_level

A = {name: i for i, (name, _) in enumerate(ACTIONS)}


def run(g: Game, action: int, steps: int):
    for _ in range(steps):
        g.step(action)


def jump_height(g: Game, actions: list[int]) -> float:
    """Tiles risen above the starting floor while playing actions then NOOP until landed."""
    y0, top = g.y, g.y
    for a in actions:
        g.step(a)
        top = min(top, g.y)
    for _ in range(200):
        if g.on_ground:
            break
        g.step(A["NOOP"])
        top = min(top, g.y)
    return (y0 - top) / TILE


def test_action_set():
    assert NUM_ACTIONS == 7
    assert [n for n, _ in ACTIONS] == ["NOOP", "LEFT", "RIGHT", "JUMP", "RIGHT_JUMP", "LEFT_JUMP", "RIGHT_RUN_JUMP"]


def test_held_and_tapped_jump_heights():
    held = jump_height(Game(flat(["P"])), [A["JUMP"]] * 12)
    tap = jump_height(Game(flat(["P"])), [A["JUMP"]])
    assert 3.0 <= held <= 4.5
    assert tap <= 2.0


def pit_level(pit: int):
    floor = "#" * 12 + "." * pit + "#" * 30
    return flat(["P" + "." * (len(floor) - 2) + "F"], width=len(floor), floor=floor)


def jump_pit(pit: int, action: int) -> Game:
    g = Game(pit_level(pit))
    edge = 12 * TILE
    while g.x + g.W < edge - TILE // 3:  # walk to the edge
        g.step(A["RIGHT"])
    far = edge + pit * TILE
    for _ in range(40):
        g.step(action if g.x + g.W <= far else A["RIGHT"])
        if g.dead or (g.on_ground and g.x + g.W > far):
            break
    return g


def test_walking_jump_clears_three_tile_pit():
    g = jump_pit(3, A["RIGHT_JUMP"])
    assert not g.dead and g.on_ground


def test_running_jump_clears_five_tile_pit_but_walking_does_not():
    assert not jump_pit(5, A["RIGHT_RUN_JUMP"]).dead
    assert jump_pit(5, A["RIGHT_JUMP"]).dead


def test_eight_tile_pit_is_impossible():
    assert jump_pit(8, A["RIGHT_RUN_JUMP"]).dead


def test_fast_fall_lands_on_thin_floor():
    rows = ["P"] + ["."] * 11 + ["####"]
    g = Game(make_level(rows + ["...."], width=4))
    run(g, A["NOOP"], 30)
    assert g.on_ground and not g.dead
    assert g.y + g.H == 13 * TILE


def test_spike_pit_and_lava_kill():
    g = Game(flat(["P...^"]))
    run(g, A["RIGHT"], 20)
    assert g.dead
    g = Game(pit_level(6))
    run(g, A["RIGHT"], 60)
    assert g.dead
    g = Game(flat(["P...."], floor="#####~~~~#####", width=14))
    run(g, A["RIGHT"], 30)
    assert g.dead


def test_enemy_side_touch_kills_and_stomp_kills_enemy():
    g = Game(flat(["P.....e"]))
    run(g, A["NOOP"], 60)
    assert g.dead
    g = Game(flat(["P"] + ["."] * 4 + ["e"]))
    for _ in range(30):
        g.step(A["NOOP"])
        if g.vy < 0:
            break
    assert not g.dead and g.vy < 0
    assert not any(e.alive for e in g.enemies)


def test_spring_launches_higher_than_held_jump():
    g = Game(flat(["P", ".", ".", "s"]))
    y0 = 12 * TILE  # top of the spring tile is the floor it bounces from
    top = g.y
    for _ in range(40):
        g.step(A["NOOP"])
        top = min(top, g.y)
    assert (y0 - (top + g.H)) / TILE > 4.5


def test_rides_moving_platform():
    rows = [".P"] + ["."] * 2 + ["==="] + ["."] * 8
    g = Game(make_level(rows + ["...F"], width=20))
    run(g, A["NOOP"], 6)
    assert g.riding is not None
    p = g.platforms[g.riding]
    dx_bot, dx_plat = g.x, p.x
    run(g, A["NOOP"], 10)
    assert g.x - dx_bot == p.x - dx_plat != 0


def test_coin_and_flag():
    g = Game(flat(["P.o..F"]))
    run(g, A["RIGHT"], 40)
    assert g.coins == 1 and g.won and not g.dead


def test_determinism_and_clone():
    lv = flat(["P....e....^...o..===....F"], width=60)
    rng = random.Random(0)
    acts = [rng.randrange(NUM_ACTIONS) for _ in range(500)]
    a, b = Game(lv), Game(lv)
    for x in acts:
        a.step(x)
        b.step(x)
    assert a.snapshot() == b.snapshot()
    c = Game(lv)
    d = c.clone()
    run(d, A["RIGHT"], 10)
    assert c.x != d.x and c.frame == 0
