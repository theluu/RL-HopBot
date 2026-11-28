"""Live demo server: streams the trained agent playing over WebSocket.

    uvicorn server.app:app --port 8766
"""
from __future__ import annotations

import asyncio
import base64
import io
from pathlib import Path

import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image

from hopbot.levels import LEVEL_IDS, WORLD_NAMES, load_level
from hopbot.model import DEFAULT_MODEL, load_policy
from hopbot.player import Player

CLOSE_UNKNOWN_LEVEL = 4404
MAX_STEPS = 5000


def encode_jpeg(frame: np.ndarray, quality: int = 85) -> str:
    buf = io.BytesIO()
    Image.fromarray(frame).save(buf, "JPEG", quality=quality)
    return base64.b64encode(buf.getvalue()).decode("ascii")


def level_info(level_id: str) -> dict:
    lv = load_level(level_id)
    return {"id": lv.id, "world": lv.world, "stage": lv.stage, "name": lv.name, "world_name": WORLD_NAMES[lv.world]}


def create_app(model_path: Path | str = DEFAULT_MODEL, steps_per_second: float = 15.0) -> FastAPI:
    app = FastAPI(title="HopBot live demo")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5174", "http://127.0.0.1:5174"],
        allow_methods=["*"],
        allow_headers=["*"],
    )
    delay = 1.0 / steps_per_second

    @app.get("/api/levels")
    def levels() -> list[dict]:
        return [level_info(i) for i in LEVEL_IDS]

    @app.websocket("/ws/play/{level_id}")
    async def play(ws: WebSocket, level_id: str) -> None:
        await ws.accept()
        if level_id not in LEVEL_IDS:
            await ws.close(code=CLOSE_UNKNOWN_LEVEL, reason=f"no level {level_id}")
            return
        policy = await asyncio.to_thread(load_policy, model_path)
        player = Player(level_id, policy=policy)
        await asyncio.to_thread(player.reset)
        receiver = asyncio.create_task(ws.receive_json())
        try:
            reason, flag, t = "time", False, 0
            for t in range(MAX_STEPS):
                r = await asyncio.to_thread(player.step)
                frames = await asyncio.to_thread(lambda: [encode_jpeg(f) for f in r.frames])
                await ws.send_json({
                    "type": "step", "t": t, "frames": frames, "action": r.action, "action_name": r.action_name,
                    "probs": r.probs, "value": r.value, "coins": r.coins, "x": r.x, "progress": r.progress,
                    "flag_get": r.flag_get,
                })
                if r.done:
                    reason, flag = r.reason, r.flag_get
                    break
                done, _ = await asyncio.wait({receiver}, timeout=delay)
                if receiver in done:
                    msg = receiver.result()  # raises WebSocketDisconnect if the client left
                    if isinstance(msg, dict) and msg.get("cmd") == "stop":
                        reason = "stopped"
                        break
                    receiver = asyncio.create_task(ws.receive_json())
            await ws.send_json({"type": "end", "flag_get": flag, "steps": t + 1, "reason": reason})
            await ws.close()
        except WebSocketDisconnect:
            pass
        finally:
            receiver.cancel()
            player.close()

    return app


app = create_app()
