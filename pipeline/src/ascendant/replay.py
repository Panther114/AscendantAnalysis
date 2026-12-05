"""Daily as-of series: health of every in-scope lab on each day up to the snapshot date.

A day is scored with only the releases dated <= that day, on the snapshot's Intelligence Index
version, and then frozen in the ledger (see `ledger`): once a later snapshot exists, that day is
never rescored, so a past rank cannot move when Artificial Analysis re-measures prices, speeds or
cost per task. Days the ledger does not hold (before the first snapshot, or a skipped run) are
reconstructed from the current snapshot and recorded.
"""

from __future__ import annotations

import datetime as dt
from dataclasses import dataclass

from ascendant.ledger import DayRow, Ledger
from ascendant.scoring import Engine, LabScore


@dataclass
class Series:
    days: list[tuple[dt.date, list[DayRow]]]
    today: list[LabScore]  # full detail for the snapshot day
    ledger: Ledger  # the input ledger plus any day scored in this run
    recorded: list[bool]  # per day: scored from that day's own snapshot (not reconstructed)


def dates(engine: Engine) -> list[dt.date]:
    rc = engine.cfg.m("replay")
    d = dt.date.fromisoformat(rc["start"])
    end = engine.u.snapshot_date
    out = []
    while d < end:
        out.append(d)
        d += dt.timedelta(days=rc["step_days"])
    out.append(end)
    return out


def run(engine: Engine, ledger: Ledger) -> Series:
    """Series up to the snapshot date; `ledger` must already match the methodology and index
    version (see `ledger.usable`). Closed days come from it, the rest are scored and recorded."""
    snap = engine.u.snapshot_date
    ledger = Ledger(ledger.methodology, ledger.index_version, dict(ledger.days))
    days: list[tuple[dt.date, list[DayRow]]] = []
    recorded: list[bool] = []
    today: list[LabScore] = []
    ranked: set[str] = set()
    for d in dates(engine):
        iso = d.isoformat()
        if d < snap and iso in ledger.days:
            rows = ledger.rows(iso)
            days.append((d, rows))
            ranked.update(row.lab for row in rows)
            recorded.append(ledger.days[iso]["asof"] == iso)
            continue
        scores = engine.score_all(d, ranked)
        days.append((d, ledger.record(d, snap, scores)))
        ranked.update(score.lab for score in scores)
        recorded.append(d == snap)
        if d == snap:
            today = scores
    return Series(days, today, ledger, recorded)
