import pytest
from conftest import D, release, universe

from ascendant import impact
from ascendant.scoring import Engine

DAY = D(2026, 3, 1)


def _engine(cfg, *shipped):
    base = [release("a-old", "alpha", D(2026, 1, 1), "Alpha", [(30, 1)], 1),
            release("b-old", "beta", D(2026, 1, 5), "Beta", [(32, 1)], 1)]
    return Engine(universe([*base, *shipped], D(2026, 4, 1)), cfg)


def test_shapley_splits_overlap_and_sums_to_the_total():
    v = {frozenset(): 0.0, frozenset("a"): 10.0, frozenset("b"): 6.0, frozenset("ab"): 12.0}
    s = impact.shapley(["a", "b"], v.__getitem__)
    assert s == {"a": pytest.approx(8.0), "b": pytest.approx(4.0)}


def test_same_day_releases_get_separate_impacts(cfg):
    big = release("a-big", "alpha", DAY, "Alpha", [(45, 1)], 1)
    small = release("a-small", "alpha", DAY, "Alpha Mini", [(20, 0.5)], 0.5)
    engine = _engine(cfg, big, small)
    got = impact.run(engine, D(2026, 2, 1))

    assert set(got) == {"a-big", "a-small"}
    assert got["a-big"].siblings == got["a-small"].siblings == 1
    assert got["a-big"].points > got["a-small"].points
    after = impact._without(engine, DAY, frozenset())
    before = impact._without(engine, DAY, frozenset({"a-big", "a-small"}))
    change = after.score_lab("alpha", DAY).raw_health - before.score_lab("alpha", DAY).raw_health
    assert got["a-big"].points + got["a-small"].points == pytest.approx(change, abs=1e-4)


def test_lone_release_is_worth_its_solo_effect(cfg):
    engine = _engine(cfg, release("a-new", "alpha", DAY, "Alpha", [(45, 1)], 1))
    i = impact.run(engine, D(2026, 2, 1))["a-new"]
    assert i.points == pytest.approx(i.solo, abs=1e-6)
    assert i.siblings == 0
    assert i.rank == 1


def test_later_releases_do_not_change_an_earlier_impact(cfg):
    new = release("a-new", "alpha", DAY, "Alpha", [(45, 1)], 1)
    later = release("b-new", "beta", D(2026, 3, 20), "Beta", [(60, 1)], 1)
    alone = impact.run(_engine(cfg, new), DAY)["a-new"]
    assert impact.run(_engine(cfg, new, later), DAY)["a-new"] == alone


def test_many_same_day_releases_stay_cheap_and_exact_in_total():
    calls = set()

    def value(s):
        calls.add(s)
        return float(max((int(p) for p in s), default=0))

    players = [str(i) for i in range(1, 19)]
    share = impact.shapley(players, value)
    assert sum(share.values()) == pytest.approx(18.0)
    assert share["18"] == max(share.values())
    assert len(calls) <= 2 * len(players) ** 2
    assert share == impact.shapley(players, value)
