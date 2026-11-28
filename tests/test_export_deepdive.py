import json

import numpy as np
import torch

from hopbot.model import Policy
from scripts.export_deepdive import export_model, parity_cases, parse_train_log


def test_export_model_writes_float32_blob_with_layer_offsets(tmp_path):
    torch.manual_seed(0)
    p = Policy().eval()
    meta = export_model(p, tmp_path)
    blob = np.fromfile(tmp_path / "model.bin", dtype="<f4")
    assert blob.size == sum(int(np.prod(v["shape"])) for v in meta["tensors"].values()) == 378936
    w = meta["tensors"]["conv.0.weight"]
    assert w["shape"] == [16, 7, 4, 4]
    np.testing.assert_array_equal(blob[w["offset"]: w["offset"] + 16 * 7 * 16], p.conv[0].weight.detach().numpy().ravel())


def test_parity_cases_have_obs_and_outputs():
    torch.manual_seed(0)
    cases = parity_cases(Policy().eval(), levels=["1-1"], every=50)
    c = cases[0]
    assert {"level", "actions", "grid", "vec", "logits", "value", "conv1_sum"} <= set(c)
    assert len(c["grid"]) == 7 * 24 * 40 and len(c["vec"]) == 6 and len(c["logits"]) == 7


def test_parse_train_log(tmp_path):
    log = tmp_path / "main.log"
    log.write_text("PPOConfig(num_envs=16)\n[    102400]   1689 sps   1.0 min  1-1:0.07/0.38\n[   1720320] unlocked 2-1\n"
                   "[   1953792] greedy: 3/8 1-1 1-2 1-3\n[  11575296]   1614 sps 119.5 min  1-1:1.00/0.99\nsaved x\n")
    s = parse_train_log(log)
    assert s["progress"] == [[1.0, 102400, 1689], [119.5, 11575296, 1614]]
    assert s["unlocks"] == [[1720320, "2-1"]]
    assert s["greedy"] == [[1953792, 3]]
    assert s["total_steps"] == 11575296
