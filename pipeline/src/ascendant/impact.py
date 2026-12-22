"""What each release did to its lab's health on launch day, separated from everything else.

A day-over-day health change mixes several causes: every release the lab shipped that day, rivals'
releases, and the passage of time (freshness decay, releases leaving the shelf). Two releases on
one day used to share that single number. Here the day is replayed with and without each release.

For a lab with releases R on day D, the players are R plus one more, "rivals": all other labs'
releases on D. v(S) is the lab's uncapped health on D when only the releases in S exist beside
everything launched before D. Each player is credited its Shapley value, the average of its
marginal effect over every order in which the players could have arrived, so

    sum(own releases) + rivals = v(all) - v(none)

holds exactly (above MAX_EXACT players a fixed set of orders is averaged instead of all of them,
which keeps the sum exact), two releases that overlap split the overlap evenly, and one that adds nothing next
to its sibling still shows what it was worth. `solo` is the effect of a release if it had been the
lab's only one that day. Health is uncapped because the 0-100 clamp would hide a gain at the top.

Everything is computed from the current snapshot (AA often lists or prices a model days after its
launch date, so the frozen daily history may not contain it on that day).
"""

from __future__ import annotations

import dataclasses
import datetime as dt
import functools
import math
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from itertools import combinations

from ascendant import stats
from ascendant.normalize import Release
from ascendant.scoring import Engine

RIVALS = "\0rivals"  # never a release slug
MAX_EXACT = 10  # players; the exact value needs a rescoring for each of 2^n subsets


@dataclass(frozen=True)
class Impact:
    release: str
    points: float  # Shapley share of the lab's launch-day change, uncapped health points
    solo: float  # effect had it been the lab's only release that day
    siblings: int  # the lab's other releases that day
    rank: int  # the lab's rank with every release of the day
    rank_without: int | None  # its rank had this release not shipped (None: not ranked)
    rivals: float  # total change in all other ranked labs' uncapped health (negative: they lost)
    lead_from: str | None  # the lab that would have led without it, when it leads because of it


def shapley(players: list[str], value: Callable[[frozenset[str]], float]) -> dict[str, float]:
    n = len(players)
    if n > MAX_EXACT:
        # Every rotation of the list, forwards and backwards: each player takes each position
        # equally often, the result is deterministic, and the cost grows as n^2 instead of 2^n.
        gains: dict[str, list[float]] = {p: [] for p in players}
        for line in (players, players[::-1]):
            for k in range(n):
                order = line[k:] + line[:k]
                for i, p in enumerate(order):
                    gains[p].append(value(frozenset(order[:i + 1])) - value(frozenset(order[:i])))
        return {p: math.fsum(g) / len(g) for p, g in gains.items()}
    weight = [math.factorial(k) * math.factorial(n - k - 1) / math.factorial(n) for k in range(n)]
    return {
        p: math.fsum(weight[len(s)] * (value(s | {p}) - value(s))
                     for s in _subsets([q for q in players if q != p]))
        for p in players
    }


def _subsets(items: list[str]) -> Iterator[frozenset[str]]:
    for k in range(len(items) + 1):
        for c in combinations(items, k):
            yield frozenset(c)


def _without(engine: Engine, day: dt.date, removed: frozenset[str]) -> Engine:
    """The engine as if `removed` (releases of `day`) and everything after `day` never shipped."""
    rels = [r for r in engine.u.releases if r.date <= day and r.slug not in removed]
    alt = Engine(dataclasses.replace(engine.u, releases=rels), engine.cfg)
    # A release's launch-day standing depends only on what existed then, so earlier ones carry over.
    alt.seed_at_release(engine, day)
    return alt


def _health(engine: Engine, lab: str, day: dt.date) -> float:
    """Uncapped health, 0 for a lab that is not ranked yet (its first release starts from 0)."""
    return engine.score_lab(lab, day).raw_health if engine.in_scope(lab, day) else 0.0


def day_impacts(engine: Engine, day: dt.date, shipped: list[Release]) -> list[Impact]:
    slugs = {r.slug for r in shipped}
    full = _without(engine, day, frozenset())
    board = full.score_all(day)
    place = {s.lab: i for i, s in enumerate(board, 1)}
    raw = {s.lab: s.raw_health for s in board}
    out = []
    for lab in sorted({r.lab for r in shipped}):
        if lab not in place:
            continue
        own = sorted(r.slug for r in shipped if r.lab == lab)
        others = frozenset(slugs - set(own))
        players = own + ([RIVALS] if others else [])

        @functools.cache
        def value(s: frozenset[str], lab=lab, own=tuple(own), others=others) -> float:
            removed = (set(own) - s) | (set() if RIVALS in s else others)
            return _health(_without(engine, day, frozenset(removed)), lab, day)

        share = shapley(players, value)
        everyone = frozenset(players)
        base = frozenset({RIVALS}) & everyone
        for slug in own:
            alt = _without(engine, day, frozenset({slug})).score_all(day)
            alt_place = {s.lab: i for i, s in enumerate(alt, 1)}
            took = place[lab] == 1 and alt and alt[0].lab != lab
            hit = math.fsum(raw[s.lab] - s.raw_health for s in alt if s.lab != lab and s.lab in raw)
            out.append(Impact(slug, stats.rnd(share[slug]), stats.rnd(value(base | {slug}) - value(base)),
                              len(own) - 1, place[lab], alt_place.get(lab),
                              stats.rnd(hit), alt[0].lab if took else None))
    return out


def run(engine: Engine, start: dt.date) -> dict[str, Impact]:
    """Impact of every release launched from `start` to the snapshot date, by release slug."""
    by_day: dict[dt.date, list[Release]] = {}
    for r in engine.u.releases:
        if start <= r.date <= engine.u.snapshot_date:
            by_day.setdefault(r.date, []).append(r)
        engine.at_release(r)  # fills the cache every counterfactual starts from
    return {i.release: i for day in sorted(by_day) for i in day_impacts(engine, day, by_day[day])}
