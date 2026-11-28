import pytest

from hopbot import levels as L
from tests.helpers import make_level


def test_parse_tiles_and_entities():
    lv = make_level([
        "P...e..===....o.F",
        "######^^##..~~sB#",
    ])
    assert lv.grid.shape == (15, 17)
    assert lv.start == (0, 13)
    assert lv.enemies == [(4, 13)]
    assert lv.platforms == [(7, 13, 3)]
    row = lv.grid[14]
    assert row[0] == L.SOLID and row[6] == L.SPIKE and row[10] == L.EMPTY
    assert row[12] == L.LAVA and row[14] == L.SPRING and row[15] == L.BRICK
    assert lv.grid[13][14] == L.COIN and lv.grid[13][16] == L.FLAG
    assert lv.grid[13][4] == L.EMPTY  # entities leave empty tiles behind


def test_metadata_and_default_time_limit():
    text = ";name Thử nghiệm\n;time 321\n" + "\n".join(["....."] * 14 + ["P..F#"])
    lv = L.parse_level(text, level_id="2-3")
    assert lv.name == "Thử nghiệm" and lv.time_limit_steps == 321
    assert (lv.world, lv.stage) == (2, 3)
    lv2 = L.parse_level("\n".join(["....."] * 14 + ["P..F#"]), level_id="1-1")
    assert lv2.time_limit_steps == 5 * 8


def test_unknown_char_raises():
    with pytest.raises(ValueError):
        make_level(["P..X", "####"])


def test_needs_start_and_flag():
    with pytest.raises(ValueError):
        L.parse_level("....F\n#####", level_id="1-1")
    with pytest.raises(ValueError):
        L.parse_level("P....\n#####", level_id="1-1")
