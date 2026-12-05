"""The history ledger: a closed day is never rescored, a restated one only on a version change."""

import dataclasses
import datetime as dt

from conftest import D, universe

from ascendant import ledger as ledger_mod
from ascendant import replay
from ascendant.export import _history_payload
from ascendant.scoring import Engine


def short_replay(cfg, start="2026-08-28"):
    m = {**cfg.methodology, "replay": {**cfg.methodology["replay"], "start": start}}
    return dataclasses.replace(cfg, methodology=m)


def run(market, cfg, snap, led=None):
    engine = Engine(universe(market, snap), cfg)
    return replay.run(engine, ledger_mod.usable(led, cfg.version, "5.0.1"))


def reprice(market, factor, lab=None):
    """The same market after Artificial Analysis re-measures cost per task (of one lab, or all)."""
    out = []
    for r in market:
        if lab is not None and r.lab != lab:
            out.append(r)
            continue
        vs = tuple(
            dataclasses.replace(
                v,
                cost=None if v.cost is None else v.cost * factor,
                cost_per_task=None if v.cost is None else v.cost * factor,
            )
            for v in r.variants
        )
        out.append(dataclasses.replace(r, variants=vs))
    return out


def test_closed_days_survive_a_data_revision(market, cfg):
    cfg = short_replay(cfg)
    day1 = run(market, cfg, D(2026, 9, 1))
    # Next day's snapshot carries re-measured costs; the unfrozen replay would move every past day.
    revised = reprice(market, 8.0, lab="alpha")
    unfrozen = run(revised, cfg, D(2026, 9, 2))
    frozen = run(revised, cfg, D(2026, 9, 2), day1.ledger)

    assert [rows for _, rows in frozen.days[:-1]] == [rows for _, rows in day1.days[:-1]] + [
        day1.days[-1][1]
    ]
    # the revision really would have changed the past, so the test is not vacuous
    assert [rows for _, rows in unfrozen.days[:-1]] != [rows for _, rows in day1.days[:-1]]


def test_snapshot_day_is_rescored_until_a_later_snapshot_closes_it(market, cfg):
    cfg = short_replay(cfg)
    first = run(market, cfg, D(2026, 9, 1))
    revised = reprice(market, 8.0, lab="alpha")
    rerun = run(revised, cfg, D(2026, 9, 1), first.ledger)
    assert rerun.days[-1][1] != first.days[-1][1]  # same-day rerun picks up new data
    nxt = run(revised, cfg, D(2026, 9, 2), rerun.ledger)
    sep1 = next(rows for d, rows in nxt.days if d == D(2026, 9, 1))
    assert sep1 == rerun.days[-1][1]  # and is closed once Sept 2 exists


def test_new_days_are_recorded_with_the_snapshot_that_scored_them(market, cfg):
    cfg = short_replay(cfg)
    s1 = run(market, cfg, D(2026, 9, 1))
    assert s1.recorded[-1] and not any(s1.recorded[:-1])  # earlier days are reconstructed
    assert {v["asof"] for v in s1.ledger.days.values()} == {"2026-09-01"}
    s3 = run(market, cfg, D(2026, 9, 3), s1.ledger)  # Sept 2 had no snapshot
    by_day = {d.isoformat(): v["asof"] for d, v in zip(
        [d for d, _ in s3.days], [s3.ledger.days[d.isoformat()] for d, _ in s3.days], strict=True)}
    assert by_day["2026-09-01"] == "2026-09-01"
    assert by_day["2026-09-02"] == "2026-09-03"  # the gap is filled from the next snapshot
    assert by_day["2026-09-03"] == "2026-09-03"
    assert s3.recorded[-3:] == [True, False, True]


def test_lab_remains_ranked_when_a_later_snapshot_drops_its_models(market, cfg):
    cfg = short_replay(cfg)
    original = run(market, cfg, D(2026, 9, 1))
    revised = [r for r in market if r.lab != "alpha"]
    next_day = run(revised, cfg, D(2026, 9, 3), original.ledger)
    original_health = next(s.health for s in original.today if s.lab == "alpha")
    assert [next(r.health for r in rows if r.lab == "alpha")
            for _, rows in next_day.days[-3:]] == [original_health, 0.0, 0.0]


def test_ledger_restates_only_on_methodology_or_index_major_change(market, cfg):
    cfg = short_replay(cfg)
    led = run(market, cfg, D(2026, 9, 1)).ledger
    assert ledger_mod.usable(led, cfg.version, "5.0.9").days == led.days  # minor Index release
    assert ledger_mod.usable(led, cfg.version, "6.0").days == {}  # new Index major version
    assert ledger_mod.usable(led, "9.9.9", "5.0.1").days == {}  # new methodology
    assert ledger_mod.usable(None, cfg.version, "5").days == {}


def test_ledger_roundtrips_through_its_file(market, cfg, tmp_path):
    cfg = short_replay(cfg)
    led = run(market, cfg, D(2026, 9, 1)).ledger
    path = tmp_path / "history" / "ledger.json"
    ledger_mod.write(led, path)
    again = ledger_mod.load(path)
    assert again is not None
    assert (again.methodology, again.index_version, again.days) == (
        led.methodology, led.index_version, led.days)
    assert path.read_text(encoding="utf-8").count("\n") == len(led.days) + 2  # a day per line
    assert ledger_mod.load(tmp_path / "missing.json") is None


def test_history_payload_reads_closed_days_from_the_ledger(market, cfg):
    cfg = short_replay(cfg)
    series = run(market, cfg, D(2026, 9, 1))
    payload = _history_payload(series)
    assert payload["dates"][-1] == "2026-09-01"
    assert payload["recorded"] == [0] * (len(payload["dates"]) - 1) + [1]
    top = series.today[0]
    assert payload["labs"][top.lab]["rank"][-1] == 1
    assert payload["labs"][top.lab]["health"][-1] == top.health
    assert dt.date.fromisoformat(payload["dates"][0]) == D(2026, 8, 28)
