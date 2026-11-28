import pytest
import torch

from hopbot.env import CHANNELS, COLS, ROWS
from hopbot.model import Policy, load_policy
from hopbot.ppo import PPOConfig, ppo_update, train


def fake_batch(n=64):
    g = torch.Generator().manual_seed(0)
    return {
        "grid": torch.rand(n, CHANNELS, ROWS, COLS, generator=g),
        "vec": torch.rand(n, 6, generator=g) * 2 - 1,
        "actions": torch.randint(0, 7, (n,), generator=g),
        "logp": torch.full((n,), -1.9459),  # log(1/7)
        "adv": torch.randn(n, generator=g),
        "returns": torch.randn(n, generator=g),
    }


def test_policy_shapes():
    p = Policy()
    logits, value = p(torch.zeros(5, CHANNELS, ROWS, COLS), torch.zeros(5, 6))
    assert logits.shape == (5, 7) and value.shape == (5,)


def test_ppo_update_lowers_loss_on_a_fixed_batch():
    torch.manual_seed(0)
    p = Policy()
    opt = torch.optim.Adam(p.parameters(), lr=1e-3)
    cfg = PPOConfig(epochs=1, minibatch=64)
    b = fake_batch()
    first = ppo_update(p, opt, b, cfg)["loss"]
    for _ in range(10):
        last = ppo_update(p, opt, b, cfg)["loss"]
    assert last < first


@pytest.mark.slow
def test_resume_keeps_optimizer_history_and_writes_minute_snapshots(tmp_path):
    base = dict(num_envs=2, rollout=32, minibatch=32, save_path=str(tmp_path / "m.pt"), log_dir=str(tmp_path / "runs"),
                eval_every_s=999, checkpoint_every_s=4, snapshot_dir=str(tmp_path / "snaps"))
    train(PPOConfig(time_budget_s=10, **base))
    first = torch.load(tmp_path / "m.pt", weights_only=False)
    assert "opt" in first and "hist" in first
    assert list((tmp_path / "snaps").glob("hopbot-m*.pt"))
    train(PPOConfig(time_budget_s=8, init_from=str(tmp_path / "m.pt"), **base))
    second = torch.load(tmp_path / "m.pt", weights_only=False)
    assert second["steps"] > first["steps"]
    assert sum(len(h) for h in second["hist"].values()) >= sum(len(h) for h in first["hist"].values())


@pytest.mark.slow
def test_short_training_run_writes_loadable_checkpoint(tmp_path):
    cfg = PPOConfig(num_envs=2, rollout=32, minibatch=32, time_budget_s=15, save_path=str(tmp_path / "m.pt"),
                    log_dir=str(tmp_path / "runs"), eval_every_s=5)
    path = train(cfg)
    p = load_policy(path)
    logits, _ = p(torch.zeros(1, CHANNELS, ROWS, COLS), torch.zeros(1, 6))
    assert torch.isfinite(logits).all()
