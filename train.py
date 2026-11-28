"""Train the HopBot agent with PPO.  Example: python train.py --minutes 120"""
import argparse
import dataclasses
import sys

from hopbot.ppo import PPOConfig, train


def parse_args(argv=None) -> PPOConfig:
    ap = argparse.ArgumentParser(description=__doc__)
    for f in dataclasses.fields(PPOConfig):
        flag = "--" + f.name.replace("_", "-")
        if f.type in ("bool", bool):
            ap.add_argument(flag, action=argparse.BooleanOptionalAction, default=f.default)
        else:
            kind = {"int": int, "float": float}.get(str(f.type), str)
            ap.add_argument(flag, type=kind, default=f.default)
    ap.add_argument("--minutes", type=float, help="time budget in minutes (overrides --time-budget-s)")
    ap.add_argument("--resume", action="store_true", help="continue from --save-path")
    a = ap.parse_args(argv)
    cfg = PPOConfig(**{f.name: getattr(a, f.name) for f in dataclasses.fields(PPOConfig)})
    if a.minutes:
        cfg.time_budget_s = a.minutes * 60
    if a.resume:
        cfg.init_from = cfg.save_path
    return cfg


if __name__ == "__main__":
    cfg = parse_args(sys.argv[1:])
    print(cfg, flush=True)
    print("saved", train(cfg))
