from hopbot.levels import parse_level

HEIGHT = 15


def make_level(rows: list[str], width: int | None = None):
    """Build a 15-row level: given rows sit at the bottom, everything above is empty."""
    w = width or max(len(r) for r in rows)
    lines = ["." * w] * (HEIGHT - len(rows)) + [r.ljust(w, ".") for r in rows]
    if not any("F" in r for r in rows):  # an out-of-reach flag keeps the level valid
        lines[0] = lines[0][:-1] + "F"
    return parse_level("\n".join(lines), level_id="t-1")


def flat(rows_above: list[str] = (), width: int = 60, floor: str | None = None):
    """Flat ground two rows thick; rows_above are placed just above the ground."""
    f = floor or "#" * width
    return make_level(list(rows_above) + [f, f], width)
