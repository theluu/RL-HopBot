"""The agent's controls: 7 button combos, each held for FRAME_SKIP frames."""
from typing import NamedTuple


class Buttons(NamedTuple):
    left: bool = False
    right: bool = False
    jump: bool = False
    run: bool = False


ACTIONS: list[tuple[str, Buttons]] = [
    ("NOOP", Buttons()),
    ("LEFT", Buttons(left=True)),
    ("RIGHT", Buttons(right=True)),
    ("JUMP", Buttons(jump=True)),
    ("RIGHT_JUMP", Buttons(right=True, jump=True)),
    ("LEFT_JUMP", Buttons(left=True, jump=True)),
    ("RIGHT_RUN_JUMP", Buttons(right=True, jump=True, run=True)),
]
NUM_ACTIONS = len(ACTIONS)
FRAME_SKIP = 4
