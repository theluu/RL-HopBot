import pytest
import torch

from hopbot.model import Policy
from hopbot.player import Player, evaluate, smoothness


@pytest.fixture(scope="module")
def untrained(tmp_path_factory):
    torch.manual_seed(0)
    path = tmp_path_factory.mktemp("m") / "untrained.pt"
    torch.save({"model": Policy().state_dict()}, path)
    return path


def test_step_result_fields(untrained):
    p = Player("1-1", model_path=untrained)
    first = p.reset()
    assert first.shape == (240, 256, 3)
    s = p.step()
    assert len(s.frames) >= 1 and s.frames[0].shape == (240, 256, 3)
    assert abs(sum(s.probs) - 1) < 1e-5 and len(s.probs) == 7
    assert s.action_name and isinstance(s.value, float)
    assert 0.0 <= s.progress <= 1.0
    p.close()


def test_smoothness_metrics():
    # right x3, stall 3 steps, left, right -> one stall of 3, 2 flips in 8 steps
    actions = [2, 2, 2, 0, 0, 0, 1, 2]
    progress = [0.1, 0.2, 0.3, 0.3, 0.3, 0.3, 0.3, 0.4]
    max_stall, flips_per_40 = smoothness(actions, progress)
    assert max_stall == 4  # steps 4-7 add no new progress
    assert flips_per_40 == pytest.approx(2 / (8 / 40))


def test_untrained_model_is_not_ok(untrained):
    r = evaluate("1-1", runs=2, model_path=untrained)
    assert r.runs == 2 and not r.ok


@pytest.mark.slow
def test_trained_model_clears_1_1():
    assert evaluate("1-1").ok
