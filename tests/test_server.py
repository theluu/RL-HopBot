import pytest
import torch
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from hopbot.model import Policy
from server.app import create_app


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    torch.manual_seed(0)
    path = tmp_path_factory.mktemp("m") / "m.pt"
    torch.save({"model": Policy().state_dict()}, path)
    return TestClient(create_app(model_path=path, steps_per_second=1000))


def test_level_list(client):
    levels = client.get("/api/levels").json()
    assert [lv["id"] for lv in levels] == ["1-1", "1-2", "1-3", "2-1", "2-2", "2-3", "3-1", "3-2"]
    assert levels[0] == {"id": "1-1", "world": 1, "stage": 1, "name": "Đồng cỏ xanh", "world_name": "Đồng cỏ"}


def test_unknown_level_closes_with_4404(client):
    with client.websocket_connect("/ws/play/9-9") as ws:
        with pytest.raises(WebSocketDisconnect) as e:
            ws.receive_json()
    assert e.value.code == 4404


def test_streams_steps_then_stops_on_request(client):
    with client.websocket_connect("/ws/play/1-1") as ws:
        m = ws.receive_json()
        assert m["type"] == "step" and m["t"] == 0
        assert "frames" not in m  # the browser simulates and draws the game itself
        assert len(m["probs"]) == 7 and m["action_name"]
        for key in ("action", "value", "coins", "x", "progress", "flag_get"):
            assert key in m
        ws.send_json({"cmd": "stop"})
        while (m := ws.receive_json())["type"] == "step":
            pass
        assert m == {"type": "end", "flag_get": False, "steps": m["steps"], "reason": "stopped"}


def test_runs_to_an_end_reason(client):
    with client.websocket_connect("/ws/play/1-1") as ws:
        while (m := ws.receive_json())["type"] == "step":
            pass
    assert m["reason"] in {"flag", "dead", "stalled", "time"}
