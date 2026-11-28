import numpy as np

from hopbot.engine import Game
from hopbot.levels import load_level
from hopbot.render import render


def test_render_shape_and_dtype():
    img = render(Game(load_level("1-1")))
    assert img.shape == (240, 256, 3) and img.dtype == np.uint8


def test_worlds_have_different_palettes():
    a = render(Game(load_level("1-1")))
    b = render(Game(load_level("2-1")))
    assert not np.array_equal(a[60, 200], b[60, 200])


def test_camera_follows_the_bot():
    g = Game(load_level("1-1"))
    first = render(g)
    for _ in range(60):
        g.step(4)
    assert not np.array_equal(first, render(g))
