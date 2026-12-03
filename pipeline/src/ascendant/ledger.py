"""Append-only ledger of daily Health results: a day, once closed, is never rescored.

The replay used to rescore every past day on each snapshot, with that snapshot's prices, speeds
and cost-per-task measurements (which Artificial Analysis re-measures continuously) and with a
cost-imputation regression refitted on today's whole catalogue. Past ranks therefore moved
from one snapshot to the next: a lab that was #2 on a given day could be #3 a week later.

The ledger fixes that. Each day is scored from the snapshot of that day and written once:

- a day strictly before the snapshot date that is already in the ledger is returned verbatim;
- a day that is missing (before the first snapshot, or a skipped run) is scored from the current
  snapshot and recorded with that snapshot's date as `asof`;
- the snapshot's own day is always rescored, so reruns on the same day stay current, and it
  closes (becomes immutable) as soon as a later snapshot exists.

The ledger is restated, in full, only when the methodology version or the Intelligence Index
version changes. Those are explicit, versioned redefinitions of the score (see
`methodology.version`), not data drift.
"""

from __future__ import annotations

import datetime as dt
import json
from dataclasses import dataclass, field
from pathlib import Path

from ascendant.scoring import LabScore

SCHEMA = 1
# Row layout inside the ledger file: [rank, health, core, leadership, lineup, momentum, freshness]
_COLS = ("rank", "health", "core", "leadership", "lineup", "momentum", "freshness_multiplier")


@dataclass(frozen=True)
class DayRow:
    """One ranked lab on one day, as recorded."""

    lab: str
    rank: int
    health: float
    core: float
    leadership: float
    lineup: float
    momentum: float
    freshness_multiplier: float


@dataclass
class Ledger:
    methodology: str
    index_version: str
    # iso date -> {"asof": iso date of the snapshot that produced it, "labs": {lab: row}}
    days: dict[str, dict] = field(default_factory=dict)

    def rows(self, day: str) -> list[DayRow]:
        labs = self.days[day]["labs"]
        out = [DayRow(lab, *vals) for lab, vals in labs.items()]
        out.sort(key=lambda r: r.rank)
        return out

    def last_day(self) -> str | None:
        return max(self.days) if self.days else None

    def record(self, day: dt.date, asof: dt.date, scores: list[LabScore]) -> list[DayRow]:
        """Stores a day's scores (already ordered best first) and returns them as rows."""
        rows = [
            DayRow(s.lab, i, s.health, s.core, s.leadership, s.lineup, s.momentum,
                   s.freshness_multiplier)
            for i, s in enumerate(scores, 1)
        ]
        self.days[day.isoformat()] = {
            "asof": asof.isoformat(),
            "labs": {r.lab: [getattr(r, c) for c in _COLS] for r in rows},
        }
        return rows

    def to_json(self) -> str:
        """Canonical JSON with one day per line, so a daily commit diffs as one added line."""
        def dump(o) -> str:
            return json.dumps(o, sort_keys=True, ensure_ascii=False, separators=(",", ":"))

        days = ",\n".join(f"{dump(d)}:{dump(self.days[d])}" for d in sorted(self.days))
        head = (f'{{"schema":{SCHEMA},"methodology":{dump(self.methodology)},'
                f'"index_version":{dump(self.index_version)},"days":{{\n')
        return head + days + "\n}}\n"



def empty(methodology: str, index_version: str) -> Ledger:
    return Ledger(methodology, index_version)


def load(path: Path) -> Ledger | None:
    if not path.exists():
        return None
    obj = json.loads(path.read_text(encoding="utf-8"))
    if obj.get("schema") != SCHEMA:
        return None
    return Ledger(obj["methodology"], obj["index_version"], obj["days"])


def write(ledger: Ledger, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(ledger.to_json(), encoding="utf-8", newline="\n")


def major(index_version: str) -> str:
    """'5.0.2' -> '5'. Only a new major version rescales scores (see `normalize.build`); a
    minor or patch release of the Index does not restate history."""
    return str(index_version).split(".")[0]


def usable(ledger: Ledger | None, methodology: str, index_version: str) -> Ledger:
    """The ledger to continue from: the stored one when it was written under the same
    methodology and Intelligence Index major version, otherwise a fresh (restated) one."""
    idx = major(index_version)
    if ledger is not None and (ledger.methodology, ledger.index_version) == (methodology, idx):
        return Ledger(ledger.methodology, ledger.index_version, dict(ledger.days))
    return empty(methodology, idx)
