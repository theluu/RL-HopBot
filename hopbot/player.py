"""Play a level with the trained model, one agent step at a time, and score how well it plays."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import numpy as np
import torch

from .actions import ACTIONS
from .env import DIRECTION, HopBotEnv
from .model import DEFAULT_MODEL, Policy, load_policy

# shifted starts used to check that a clear is not luck: (tiles, frames to wait)
EVAL_STARTS = [(0, 0), (1, 0), (2, 0), (0, 15), (1, 15), (2, 15), (0, 30), (1, 30), (2, 30), (1, 7)]
MAX_STALL, MAX_FLIPS_PER_40, MIN_PASSES = 60, 1.0, 9


@dataclass
class StepResult:
    frames: list[np.ndarray]
    action: int
    action_name: str
    probs: list[float]
    value: float
    coins: int
    x: float
    progress: float
    flag_get: bool
    done: bool
    reason: str | None = None  # flag | dead | stalled | time


class Player:
    def __init__(self, level_id: str, model_path: Path | str = DEFAULT_MODEL, shift: int = 0, wait: int = 0,
                 policy: Policy | None = None, record: bool = True):
        self.level_id, self.shift, self.wait = level_id, shift, wait
        self.policy = policy or load_policy(model_path)
        self.env = HopBotEnv([level_id], jitter=False, record=record)
        self.obs = None

    def reset(self) -> np.ndarray | None:
        self.obs, info = self.env.reset(options={"level": self.level_id, "shift": self.shift, "wait": self.wait})
        return info["frames"][0] if "frames" in info else None

    def step(self) -> StepResult:
        with torch.no_grad():
            logits, value = self.policy(torch.from_numpy(self.obs["grid"])[None], torch.from_numpy(self.obs["vec"])[None])
        probs = torch.softmax(logits[0], 0)
        a = int(probs.argmax())
        self.obs, _, term, trunc, info = self.env.step(a)
        reason = None
        if term or trunc:
            reason = "flag" if info["flag_get"] else "dead" if info["dead"] else "stalled" if info["stalled"] else "time"
        return StepResult(info.get("frames", []), a, ACTIONS[a][0], [float(p) for p in probs], float(value[0]),
                          info["coins"], info["x"], float(info["progress"]), bool(info["flag_get"]), term or trunc, reason)

    def close(self):
        self.env.close()


def smoothness(actions: list[int], progress: list[float]) -> tuple[int, float]:
    """Longest run of steps without new progress, and left/right direction flips per 40 steps."""
    best, run, max_stall = -1.0, 0, 0
    for p in progress:
        if p > best:
            best, run = p, 0
        else:
            run += 1
            max_stall = max(max_stall, run)
    flips, last = 0, 0
    for a in actions:
        d = DIRECTION[ACTIONS[a][0]]
        if d:
            if last and d != last:
                flips += 1
            last = d
    return max_stall, flips * 40 / max(1, len(actions))


@dataclass
class EvalResult:
    level: str
    passes: int
    runs: int
    canonical_pass: bool
    max_stall: int
    flips_per_40: float
    steps: int  # canonical run length

    @property
    def ok(self) -> bool:
        return (self.canonical_pass and self.passes >= min(MIN_PASSES, self.runs)
                and self.max_stall <= MAX_STALL and self.flips_per_40 <= MAX_FLIPS_PER_40)


def evaluate(level_id: str, runs: int = 10, model_path: Path | str = DEFAULT_MODEL, policy: Policy | None = None) -> EvalResult:
    policy = policy or load_policy(model_path)
    passes, canonical, worst_stall, worst_flips, steps0 = 0, False, 0, 0.0, 0
    for i, (shift, wait) in enumerate(EVAL_STARTS[:runs]):
        p = Player(level_id, shift=shift, wait=wait, policy=policy, record=False)
        p.reset()
        actions, prog = [], []
        while True:
            s = p.step()
            actions.append(s.action)
            prog.append(s.progress)
            if s.done:
                break
        p.close()
        if s.flag_get:
            passes += 1
            stall, flips = smoothness(actions, prog)
            worst_stall, worst_flips = max(worst_stall, stall), max(worst_flips, flips)
        if i == 0:
            canonical, steps0 = s.flag_get, len(actions)
    return EvalResult(level_id, passes, runs, canonical, worst_stall, worst_flips, steps0)
