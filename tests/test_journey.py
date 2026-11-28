from pathlib import Path

from scripts.build_journey import journey, pick_snapshots, snapshot_minute


def test_journey_converts_steps_to_minutes_and_finds_unlocks():
    t0 = 1000.0
    scalars = {
        "greedy/cleared": [(t0 + 600, 1, 0.0), (t0 + 1200, 2, 3.0)],
        "pass/1-1": [(t0, 1, 0.0), (t0 + 60, 2, 0.5), (t0 + 120, 3, 1.0)],
        "pass/2-1": [(t0 + 300, 5, 0.1), (t0 + 360, 6, 0.4)],
        "loss/loss": [(t0, 1, 9.0)],
    }
    j = journey(scalars)
    assert j["greedy"] == [[10.0, 3 - 3], [20.0, 3]]
    assert j["levels"]["1-1"] == [[0.0, 0.0], [1.0, 0.5], [2.0, 1.0]]
    assert j["unlock"] == {"1-1": 0.0, "2-1": 5.0}
    assert j["minutes"] == 20.0


def test_journey_downsamples_long_series():
    scalars = {"pass/1-1": [(float(i), i, i / 1000) for i in range(1000)]}
    pts = journey(scalars, max_points=50)["levels"]["1-1"]
    assert len(pts) <= 51 and pts[-1][1] == 0.999


def test_snapshot_minute_comes_from_the_file_name():
    assert snapshot_minute(Path("runs/snapshots/hopbot-m045.pt")) == 45
    assert snapshot_minute(Path("runs/snapshots/other.pt")) is None


def test_pick_snapshots_takes_the_nearest_to_each_minute():
    snaps = [(m + 0.4, f"s{m}") for m in range(30, 125, 5)]
    assert [s for _, s in pick_snapshots(snaps, [35, 44, 56])] == ["s35", "s45", "s55"]
    assert pick_snapshots(snaps[:1], [35, 45]) == snaps[:1]
    assert pick_snapshots([], [35]) == []
