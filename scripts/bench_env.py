import sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np
from hopbot.env import HopBotEnv
env = HopBotEnv(); env.reset(seed=0); rng = np.random.default_rng(0); n = 0; t = time.perf_counter()
while n < 10000:
    _, _, te, tr, _ = env.step(int(rng.integers(7))); n += 1
    if te or tr: env.reset()
print(f"{n / (time.perf_counter() - t):.0f} env steps/s")
