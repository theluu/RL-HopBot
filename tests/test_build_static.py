import json

import torch

from hopbot.model import Policy
from scripts.build_static import build_level, write_level_list


def test_build_level_writes_steps_with_actions(tmp_path):
    torch.manual_seed(0)
    model = tmp_path / "m.pt"
    torch.save({"model": Policy().state_dict()}, model)
    info = build_level("1-1", tmp_path, model_path=model, max_steps=6)
    assert not (tmp_path / "1_1.mp4").exists()
    data = json.loads((tmp_path / "1_1.json").read_text())
    assert data["fps"] == 60 and 1 <= len(data["steps"]) <= 6
    first, second = data["steps"][0], data["steps"][1]
    assert first["t"] == 0 and second["t"] == 4  # 4 frames per agent step
    assert set(first) == {"t", "action", "action_name", "probs", "value", "coins", "x", "progress", "flag_get"}
    assert info["id"] == "1-1" and info["steps"] == len(data["steps"])


def test_level_list_file(tmp_path):
    write_level_list(tmp_path)
    levels = json.loads((tmp_path / "levels.json").read_text())
    assert len(levels) == 8 and levels[-1]["name"] == "Tháp lửa"
