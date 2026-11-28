import numpy as np
import pytest

from hopbot.actions import FRAME_SKIP
from hopbot.env import HopBotEnv
from hopbot.levels import LEVEL_IDS, SOLIDS, load_level
from hopbot.engine import TILE
from hopbot.solver import solve


def test_observation_matches_space():
    env = HopBotEnv(["1-1"], jitter=False)
    obs, info = env.reset(seed=0)
    assert obs["grid"].shape == (7, 24, 40) and obs["grid"].dtype == np.float32
    assert obs["vec"].shape == (6,)
    assert env.observation_space.contains(obs)
    assert info["level"] == "1-1"


def test_solver_path_reaches_flag():
    env = HopBotEnv(["1-1"], jitter=False)
    env.reset(seed=0)
    total, term, info = 0.0, False, {}
    for a in solve(load_level("1-1")):
        _, r, term, trunc, info = env.step(a)
        total += r
        assert not trunc
        if term:
            break
    assert term and info["flag_get"] and total > 50


def test_death_is_penalised():
    env = HopBotEnv(["1-1"], jitter=False)
    env.reset(seed=0)
    for _ in range(400):  # walking right without jumping falls into the first pit
        _, r, term, trunc, info = env.step(2)
        if term:
            break
    assert term and info["dead"] and r < 0


def test_standing_still_ends_the_episode_as_a_failure():
    env = HopBotEnv(["1-1"], jitter=False, stall_limit=20)
    env.reset(seed=0)
    for i in range(20):
        _, r, term, trunc, info = env.step(0)
    assert term and info["stalled"] and not info["flag_get"] and r <= -5


def test_time_limit_truncates():
    env = HopBotEnv(["1-1"], jitter=False)
    env.reset(seed=0)
    env.time_limit = 5
    out = [env.step(0) for _ in range(5)]
    assert out[-1][3] and not out[-1][2]


@pytest.mark.parametrize("level_id", LEVEL_IDS)
def test_jittered_starts_are_safe(level_id):
    env = HopBotEnv([level_id], jitter=True)
    for seed in range(10):
        env.reset(seed=seed)
        g = env.game
        assert not g._overlaps_solid(g.x, g.y)
        _, _, term, _, info = env.step(0)
        assert not term and not info["dead"]


def test_same_seed_same_observations():
    def rollout():
        env = HopBotEnv(LEVEL_IDS, jitter=True)
        obs, _ = env.reset(seed=3)
        seq = [obs["grid"].sum(), *obs["vec"]]
        rng = np.random.default_rng(1)
        for _ in range(50):
            obs, *_ = env.step(int(rng.integers(7)))
            seq += [obs["grid"].sum(), *obs["vec"]]
        return np.array(seq)
    assert np.array_equal(rollout(), rollout())


def test_reset_options_pick_level_and_shift():
    env = HopBotEnv(LEVEL_IDS, jitter=False)
    _, info = env.reset(options={"level": "3-2", "shift": 2, "wait": 10})
    assert info["level"] == "3-2"
    assert env.game.frame == 10
    assert env.game.start_x // TILE == load_level("3-2").start[0] + 2


def test_record_returns_frames_per_tick():
    env = HopBotEnv(["1-1"], jitter=False, record=True)
    env.reset(seed=0)
    _, _, _, _, info = env.step(2)
    assert len(info["frames"]) == FRAME_SKIP
    assert info["frames"][0].shape == (240, 256, 3)


def test_grid_sees_ground_under_the_bot():
    env = HopBotEnv(["1-1"], jitter=False)
    obs, _ = env.reset(seed=0)
    solid = obs["grid"][0]
    assert solid[13:17, 8:10].all()  # the 2-tile floor under the bot's feet (4 cells)
    assert not solid[17:, 8:10].any()  # below the level is open (falling out kills)
    assert not solid[:12, 8:10].any()
