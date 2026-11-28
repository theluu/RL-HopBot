"""Data for the "Hiểu sâu" (deep dive) page: model weights for in-browser inference, parity fixtures,
and the story of the run (commits, hardware, training log, evaluation).

    python scripts/export_deepdive.py
"""
from __future__ import annotations

import json
import platform
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import torch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from hopbot.engine import Game  # noqa: E402
from hopbot.env import HopBotEnv  # noqa: E402
from hopbot.levels import LEVEL_IDS  # noqa: E402
from hopbot.model import DEFAULT_MODEL, Policy, load_policy  # noqa: E402
from hopbot.player import evaluate  # noqa: E402

STATIC = ROOT / "web" / "public" / "static-data"
GAME_DIR = ROOT / "web" / "src" / "game"


def export_model(policy: Policy, out_dir: Path) -> dict:
    out_dir.mkdir(parents=True, exist_ok=True)
    tensors, chunks, offset = {}, [], 0
    for name, t in policy.state_dict().items():
        a = t.detach().cpu().numpy().astype("<f4").ravel()
        tensors[name] = {"shape": list(t.shape), "offset": offset}
        chunks.append(a)
        offset += a.size
    np.concatenate(chunks).tofile(out_dir / "model.bin")
    meta = {"tensors": tensors, "count": offset}
    (out_dir / "model.json").write_text(json.dumps(meta))
    return meta


def parity_cases(policy: Policy, levels=("1-1", "3-2"), every: int = 40) -> list[dict]:
    """Observations along the AI's own run, with the network's outputs, for checking the TS port."""
    cases = []
    for lid in levels:
        env = HopBotEnv([lid], jitter=False)
        obs, _ = env.reset(options={"level": lid})
        actions = []
        for i in range(2000):
            g, v = torch.from_numpy(obs["grid"])[None], torch.from_numpy(obs["vec"])[None]
            with torch.no_grad():
                logits, value = policy(g, v)
                conv1 = torch.relu(policy.conv[0](g))
            if i % every == 0:
                cases.append({"level": lid, "actions": list(actions), "grid": obs["grid"].ravel().tolist(),
                              "vec": obs["vec"].tolist(), "logits": logits[0].tolist(), "value": float(value[0]),
                              "conv1_sum": float(conv1.sum())})
            a = int(logits.argmax())
            actions.append(a)
            obs, _, term, trunc, _ = env.step(a)
            if term or trunc:
                break
    return cases


def parse_train_log(path: Path) -> dict:
    progress, unlocks, greedy = [], [], []
    for line in path.read_text().splitlines():
        if m := re.match(r"\[\s*(\d+)\]\s+(\d+) sps\s+([\d.]+) min", line):
            progress.append([float(m.group(3)), int(m.group(1)), int(m.group(2))])
        elif m := re.match(r"\[\s*(\d+)\] unlocked (\S+)", line):
            unlocks.append([int(m.group(1)), m.group(2)])
        elif m := re.match(r"\[\s*(\d+)\] greedy: (\d+)/", line):
            greedy.append([int(m.group(1)), int(m.group(2))])
    total = max([p[1] for p in progress] + [0])
    return {"progress": progress, "unlocks": unlocks, "greedy": greedy, "total_steps": total}


def _sh(cmd: list[str]) -> str:
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=10).stdout.strip()
    except Exception:  # noqa: BLE001
        return ""


def story() -> dict:
    commits = [line.split("\t", 2) for line in _sh(["git", "-C", str(ROOT), "log", "--reverse", "--format=%h\t%ad\t%s",
                                                     "--date=format:%Y-%m-%d %H:%M"]).splitlines()]
    mem = _sh(["sysctl", "-n", "hw.memsize"])
    hw = {
        "cpu": _sh(["sysctl", "-n", "machdep.cpu.brand_string"]) or platform.processor(),
        "physical_cores": _sh(["sysctl", "-n", "hw.physicalcpu"]),
        "logical_cores": _sh(["sysctl", "-n", "hw.logicalcpu"]),
        "memory_gb": round(int(mem) / 2**30) if mem.isdigit() else None,
        "os": f"macOS {_sh(['sw_vers', '-productVersion'])}".strip(),
        "python": platform.python_version(),
        "torch": torch.__version__,
        "numpy": np.__version__,
        # measured with top/ps during the main run (see the conversation log): whole machine ~70% busy,
        # training processes ~510% of 1200%, load average ~12, no thermal throttling.
        "measured": {"cpu_total_pct": 70, "python_pct": 510, "load_avg": 12, "sps": 1645},
    }
    log = ROOT / "runs" / "main.log"
    policy = load_policy(DEFAULT_MODEL)
    ev = [evaluate(i, policy=policy).__dict__ for i in LEVEL_IDS]
    return {"commits": commits, "hardware": hw, "train": parse_train_log(log) if log.exists() else None, "eval": ev,
            "params": sum(p.numel() for p in policy.parameters())}


def main() -> int:
    policy = load_policy(DEFAULT_MODEL)
    export_model(policy, STATIC)
    (GAME_DIR / "nn-parity.json").write_text(json.dumps(parity_cases(policy), separators=(",", ":")))
    (STATIC / "story.json").write_text(json.dumps(story(), ensure_ascii=False, separators=(",", ":")))
    print("wrote model.bin, model.json, story.json, nn-parity.json")
    return 0


if __name__ == "__main__":
    sys.exit(main())
