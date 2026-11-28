"""PPO with parallel environments on CPU, a level curriculum and a wall-clock budget."""
from __future__ import annotations

import time
from collections import defaultdict, deque
from dataclasses import asdict, dataclass
from pathlib import Path

import gymnasium as gym
import numpy as np
import torch
from torch.distributions import Categorical
from torch.utils.tensorboard import SummaryWriter

from .env import HopBotEnv
from .levels import LEVEL_IDS
from .model import Policy


@dataclass
class PPOConfig:
    num_envs: int = 16
    rollout: int = 256
    epochs: int = 3
    minibatch: int = 1024
    lr: float = 2.5e-4
    gamma: float = 0.99
    gae: float = 0.95
    clip: float = 0.2
    ent: float = 0.01
    vf: float = 0.5
    max_grad_norm: float = 0.5
    reward_scale: float = 0.1
    time_budget_s: float = 7200
    save_path: str = "trained_models/hopbot.pt"
    log_dir: str = "runs"
    curriculum: bool = True
    unlock_at: float = 0.7
    init_from: str | None = None
    checkpoint_every_s: float = 300
    eval_every_s: float = 600
    torch_threads: int = 6  # used for updates; rollouts use 2 so envs keep the other cores
    snapshot_dir: str | None = "runs/snapshots"  # a copy per checkpoint, named by training minute
    seed: int = 0


def ppo_update(policy: Policy, opt: torch.optim.Optimizer, b: dict, cfg: PPOConfig) -> dict:
    n = b["actions"].shape[0]
    stats = defaultdict(float)
    count = 0
    for _ in range(cfg.epochs):
        perm = torch.randperm(n)
        for i in range(0, n, cfg.minibatch):
            idx = perm[i:i + cfg.minibatch]
            logits, value = policy(b["grid"][idx], b["vec"][idx])
            dist = Categorical(logits=logits)
            logp = dist.log_prob(b["actions"][idx])
            ratio = (logp - b["logp"][idx]).exp()
            adv = b["adv"][idx]
            adv = (adv - adv.mean()) / (adv.std() + 1e-8) if len(idx) > 1 else adv
            pg = -torch.min(ratio * adv, ratio.clamp(1 - cfg.clip, 1 + cfg.clip) * adv).mean()
            vloss = (value - b["returns"][idx]).pow(2).mean()
            ent = dist.entropy().mean()
            loss = pg + cfg.vf * vloss - cfg.ent * ent
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(policy.parameters(), cfg.max_grad_norm)
            opt.step()
            stats["loss"] += loss.item()
            stats["pg"] += pg.item()
            stats["vloss"] += vloss.item()
            stats["entropy"] += ent.item()
            count += 1
    return {k: v / count for k, v in stats.items()}


def _make_env():
    return HopBotEnv(LEVEL_IDS, jitter=True)


def greedy_pass(policy: Policy, level_ids) -> dict[str, bool]:
    """Play each level once from the canonical start with argmax actions."""
    out = {}
    env = HopBotEnv(LEVEL_IDS, jitter=False)
    for lid in level_ids:
        obs, _ = env.reset(options={"level": lid})
        while True:
            with torch.no_grad():
                logits, _ = policy(torch.from_numpy(obs["grid"])[None], torch.from_numpy(obs["vec"])[None])
            obs, _, term, trunc, info = env.step(int(logits.argmax()))
            if term or trunc:
                out[lid] = bool(info["flag_get"])
                break
    return out


class Curriculum:
    def __init__(self, enabled: bool, unlock_at: float, window: int = 30):
        self.order = list(LEVEL_IDS)
        self.unlocked = [i for i in self.order if i.startswith("1-")] if enabled else list(self.order)
        self.unlock_at = unlock_at
        self.hist = {i: deque(maxlen=window) for i in self.order}
        self.prog = {i: deque(maxlen=window) for i in self.order}

    def record(self, level: str, won: bool, progress: float = 0.0):
        self.hist[level].append(1.0 if won else 0.0)
        self.prog[level].append(progress)

    def progress(self, level: str) -> float:
        h = self.prog[level]
        return sum(h) / len(h) if h else 0.0

    def rate(self, level: str) -> float:
        h = self.hist[level]
        return sum(h) / len(h) if h else 0.0

    def maybe_unlock(self) -> bool:
        if len(self.unlocked) == len(self.order):
            return False
        if all(len(self.hist[i]) >= 10 and self.rate(i) >= self.unlock_at for i in self.unlocked):
            self.unlocked.append(self.order[len(self.unlocked)])
            return True
        return False

    def sampling_list(self) -> list[str]:
        """Levels repeated by how much they still fail, so practice goes where it is needed."""
        out = []
        for i in self.unlocked:
            out += [i] * (1 + int(round(6 * (1 - self.rate(i)))))
        return out


def _save(path: Path, policy: Policy, opt, cfg: PPOConfig, steps: int, cur: Curriculum, minutes: float):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    data = {"model": policy.state_dict(), "opt": opt.state_dict(), "steps": steps, "minutes": minutes,
            "unlocked": cur.unlocked, "rates": {i: cur.rate(i) for i in cur.order},
            "hist": {i: list(h) for i, h in cur.hist.items()}, "prog": {i: list(h) for i, h in cur.prog.items()}}
    torch.save(data, tmp)
    tmp.replace(path)
    if cfg.snapshot_dir:
        snap = Path(cfg.snapshot_dir)
        snap.mkdir(parents=True, exist_ok=True)
        torch.save({"model": data["model"], "steps": steps, "minutes": minutes}, snap / f"hopbot-m{round(minutes):03d}.pt")


def train(cfg: PPOConfig) -> Path:
    torch.manual_seed(cfg.seed)
    torch.set_num_threads(2)
    save_path = Path(cfg.save_path)
    policy = Policy()
    cur = Curriculum(cfg.curriculum, cfg.unlock_at)
    steps, prev_minutes, data = 0, 0.0, None
    if cfg.init_from:
        data = torch.load(cfg.init_from, map_location="cpu", weights_only=False)
        policy.load_state_dict(data["model"] if "model" in data else data)
        steps = int(data.get("steps", 0))
        prev_minutes = float(data.get("minutes", 0.0))
        if data.get("unlocked"):
            cur.unlocked = list(data["unlocked"])
        for i, h in data.get("hist", {}).items():
            cur.hist[i].extend(h)
        for i, h in data.get("prog", {}).items():
            cur.prog[i].extend(h)
    opt = torch.optim.Adam(policy.parameters(), lr=cfg.lr, eps=1e-5)
    if data and "opt" in data:
        opt.load_state_dict(data["opt"])
    start_steps = steps
    minutes = lambda: prev_minutes + (time.time() - start) / 60  # noqa: E731
    writer = SummaryWriter(cfg.log_dir)
    envs = gym.vector.AsyncVectorEnv([_make_env] * cfg.num_envs, autoreset_mode=gym.vector.AutoresetMode.SAME_STEP)
    envs.call("set_levels", cur.sampling_list())
    obs, _ = envs.reset(seed=cfg.seed)
    n, T = cfg.num_envs, cfg.rollout
    start = last_ckpt = last_eval = last_print = time.time()
    try:
        while time.time() - start < cfg.time_budget_s:
            frac = max(0.05, 1 - (time.time() - start) / cfg.time_budget_s)
            for g in opt.param_groups:
                g["lr"] = cfg.lr * frac
            grids = torch.zeros(T, n, *obs["grid"].shape[1:])
            vecs = torch.zeros(T, n, obs["vec"].shape[1])
            acts = torch.zeros(T, n, dtype=torch.long)
            logps, vals, rews, dones = (torch.zeros(T, n) for _ in range(4))
            for t in range(T):
                g_t, v_t = torch.from_numpy(obs["grid"]), torch.from_numpy(obs["vec"])
                with torch.no_grad():
                    logits, value = policy(g_t, v_t)
                dist = Categorical(logits=logits)
                a = dist.sample()
                grids[t], vecs[t], acts[t], logps[t], vals[t] = g_t, v_t, a, dist.log_prob(a), value
                obs, r, term, trunc, info = envs.step(a.numpy())
                done = term | trunc
                rews[t] = torch.from_numpy(r.astype(np.float32)) * cfg.reward_scale
                dones[t] = torch.from_numpy(done.astype(np.float32))
                if done.any():
                    fi = info.get("final_info", {})
                    for k in np.nonzero(done)[0]:
                        cur.record(fi["level"][k], bool(fi["flag_get"][k]), float(fi["progress"][k]))
            steps += T * n
            with torch.no_grad():
                _, next_v = policy(torch.from_numpy(obs["grid"]), torch.from_numpy(obs["vec"]))
            adv = torch.zeros(T, n)
            last = torch.zeros(n)
            for t in reversed(range(T)):
                nv = next_v if t == T - 1 else vals[t + 1]
                nonterm = 1 - dones[t]
                delta = rews[t] + cfg.gamma * nv * nonterm - vals[t]
                last = delta + cfg.gamma * cfg.gae * nonterm * last
                adv[t] = last
            batch = {"grid": grids.flatten(0, 1), "vec": vecs.flatten(0, 1), "actions": acts.flatten(),
                     "logp": logps.flatten(), "adv": adv.flatten(), "returns": (adv + vals).flatten()}
            torch.set_num_threads(cfg.torch_threads)
            stats = ppo_update(policy, opt, batch, cfg)
            torch.set_num_threads(2)
            if cfg.curriculum and cur.maybe_unlock():
                print(f"[{steps:>10}] unlocked {cur.unlocked[-1]}", flush=True)
            envs.call("set_levels", cur.sampling_list())
            now = time.time()
            for k, v in stats.items():
                writer.add_scalar(f"loss/{k}", v, steps)
            for i in cur.unlocked:
                writer.add_scalar(f"pass/{i}", cur.rate(i), steps)
            if now - last_print > 60:
                last_print = now
                rates = " ".join(f"{i}:{cur.rate(i):.2f}/{cur.progress(i):.2f}" for i in cur.unlocked)
                print(f"[{steps:>10}] {(steps - start_steps) / (now - start):6.0f} sps {(now - start) / 60:5.1f} min  {rates}", flush=True)
            if now - last_eval > cfg.eval_every_s:
                last_eval = now
                res = greedy_pass(policy, LEVEL_IDS)
                writer.add_scalar("greedy/cleared", sum(res.values()), steps)
                print(f"[{steps:>10}] greedy: {sum(res.values())}/{len(res)} " + " ".join(i for i, ok in res.items() if ok), flush=True)
            if now - last_ckpt > cfg.checkpoint_every_s:
                last_ckpt = now
                _save(save_path, policy, opt, cfg, steps, cur, minutes())
    except KeyboardInterrupt:
        print("interrupted, saving", flush=True)
    finally:
        envs.close()
        _save(save_path, policy, opt, cfg, steps, cur, minutes())
        writer.close()
    return save_path
