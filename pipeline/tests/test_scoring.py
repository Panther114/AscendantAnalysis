import dataclasses
"""Behavioural and property tests on a synthetic market (no network, no snapshot)."""

import datetime as dt

from conftest import D, release, universe

from ascendant.field import launch_tiers, tier_of
from ascendant.scoring import Engine

TODAY = D(2026, 9, 1)


def test_materiality_margin_tracks_the_easier_cutoff(cfg):
    first = release("first", "a", D(2026, 7, 1), "A", [(51.8, 2)], 2)
    terra = release("terra", "a", D(2026, 8, 1), "B", [(48.1, 2)], 2)
    e = Engine(universe([first, terra], TODAY), cfg)
    assert e.materiality_margin(first) is None
    assert round(e.materiality_margin(terra), 1) == -0.7
    assert not e.at_release(terra)[1]
    stronger = release("stronger", "a", D(2026, 8, 2), "C", [(49.1, 3)], 2)
    e = Engine(universe([first, terra, stronger], TODAY), cfg)
    assert round(e.materiality_margin(stronger), 1) == 0.3
    assert e.at_release(stronger)[1]


def scores(market, cfg, date=TODAY):
    return {s.lab: s for s in Engine(universe(market, date), cfg).score_all(date)}


def test_deterministic(market, cfg):
    a = [(s.lab, s.health) for s in scores(market, cfg).values()]
    b = [(s.lab, s.health) for s in scores(list(reversed(market)), cfg).values()]
    assert a == b


def test_intelligence_leader_wins_intelligence_lead(market, cfg):
    s = scores(market, cfg)
    lead = {ld.axis: ld for ld in s["alpha"].leads}["intelligence"]
    assert lead.margin == 5.0 and lead.rival_lab == "beta"
    assert lead.score > 0.5


def test_cheap_specialist_beats_its_raw_capability(market, cfg):
    s = scores(market, cfg)
    # Gamma has only one weak-ish line but owns the cheap end of the frontier.
    leads = {ld.axis: ld.score for ld in s["gamma"].leads}
    assert leads["value"] > 0.5
    assert s["gamma"].health > s["eps"].health


def test_declining_line_has_negative_trend(market, cfg):
    s = scores(market, cfg)
    assert s["delta"].momentum_slope < 0
    assert s["delta"].momentum < 1.0


def test_dominant_rival_release_never_raises_health(market, cfg):
    base = scores(market, cfg)
    killer = release("zeta-1", "zeta", D(2026, 8, 30), "Zeta",
                     [(60, 0.01)], 0.01)
    after = scores([*market, killer], cfg)
    # Tolerance of one rounding unit: the rival refits the field-wide value regression, which can
    # nudge a weak lab's soft value rank in its tier up by a hair (0.084 -> 0.086 for eps); the
    # missing-tier credit carries that into Lineup. Anything beyond rounding is a real violation.
    for lab, s in base.items():
        assert after[lab].health <= s.health + 0.1, lab


def test_freshness_never_increases_without_releases(market, cfg):
    e = Engine(universe(market, D(2027, 6, 1)), cfg)
    prev = 2.0
    d = D(2026, 9, 1)
    while d <= D(2027, 6, 1):
        phi = e.freshness("alpha", d)[0]
        assert phi <= prev
        prev = phi
        d += dt.timedelta(days=7)


def test_launch_tiers_respect_price_order_within_lab(market, cfg):
    u = universe(market, TODAY)
    tiers = launch_tiers(u, cfg)
    order = {"small": 0, "mid": 1, "frontier": 2}
    alpha = sorted((r for r in u.releases if r.lab == "alpha"), key=lambda r: r.price_blend)
    ranks = [order[tiers[r.slug]] for r in alpha]
    assert ranks == sorted(ranks)


def test_lab_scope_min_releases(market, cfg):
    solo = release("solo-1", "solo", D(2026, 8, 1), "Solo", [(30, 1.0)], 1.0)
    assert "solo" in scores([*market, solo], cfg)  # methodology 1.7.0: one release is enough
    strict = dataclasses.replace(cfg, methodology={
        **cfg.methodology, "lab_scope": {**cfg.m("lab_scope"), "min_releases": 2}})
    assert "solo" not in scores([*market, solo], strict)


def test_lab_scope_requires_priced_model(market, cfg):
    unpriced = [
        release("ghost-1", "ghost", D(2026, 7, 1), "Ghost", [(35, None)], None),
        release("ghost-2", "ghost", D(2026, 8, 1), "Ghost Big", [(40, None)], None),
    ]
    s = scores([*market, *unpriced], cfg)
    assert "ghost" not in s
    # still a rival: its 40-point model doesn't change who leads, but the lab isn't ranked
    assert s["alpha"].health == scores(market, cfg)["alpha"].health


def test_health_bounded(market, cfg):
    for s in scores(market, cfg).values():
        assert 0.0 <= s.health <= 100.0


def test_tier_depends_only_on_the_release_itself(market, cfg):
    before = {r.slug: tier_of(r, cfg) for r in universe(market, TODAY).releases}
    # Crowd the field with cheap, expensive and backdated rivals: no existing tier may move.
    extra = [release(f"x-{i}", f"x{i}", D(2026, 6, 1), f"X{i}", [(30, 1.0)], p)
             for i, p in enumerate((0.05, 0.1, 0.15, 0.2, 0.3, 25.0, 40.0))]
    after = {r.slug: tier_of(r, cfg) for r in universe([*market, *extra], TODAY).releases}
    assert {k: after[k] for k in before} == before
    assert launch_tiers(universe([*market, *extra], TODAY), cfg) == after


def test_tier_cutoffs(cfg):
    tc = cfg.m("tiers")
    at = lambda price: tier_of(release("r", "lab", D(2026, 1, 1), "R", [(30, 1.0)], price), cfg)  # noqa: E731
    assert at(tc["frontier_min_price"]) == "frontier"
    assert at(tc["frontier_min_price"] - 0.01) == "mid"
    assert at(tc["mid_min_price"]) == "mid"
    assert at(tc["mid_min_price"] - 0.01) == "small"
    assert tier_of(release("r", "lab", D(2026, 1, 1), "R", [(30, None)], None), cfg) is None


def test_weak_side_release_does_not_hide_its_flagship(cfg):
    flagship = release("big-1", "omega", D(2026, 8, 1), "Omega", [(45, 5.0)], 5.0)
    side = release("big-1-chat", "omega", D(2026, 8, 1), "Omega", [(30, None)], None)
    active = {r.slug for r in Engine(universe([flagship, side], TODAY), cfg).field(TODAY).active}
    assert active == {"big-1", "big-1-chat"}


def test_comparable_successor_still_supersedes(cfg):
    old = release("o-1", "omega", D(2026, 6, 1), "Omega", [(45, 5.0)], 5.0)
    new = release("o-2", "omega", D(2026, 8, 1), "Omega", [(44, 4.0)], 5.0)  # within the gap
    active = {r.slug for r in Engine(universe([old, new], TODAY), cfg).field(TODAY).active}
    assert active == {"o-2"}


def test_unpriced_successor_does_not_hide_its_priced_predecessor(cfg):
    old = release("f-1", "omega", D(2026, 6, 1), "Omega Flash", [(30, 1.2)], 0.45)
    new = release("f-2", "omega", D(2026, 8, 30), "Omega Flash", [(33, None)], None)
    e = Engine(universe([old, new], TODAY), cfg)
    assert {r.slug for r in e.field(TODAY).active} == {"f-1", "f-2"}
    assert [s.release for s in e.lineup("omega", e.field(TODAY))[1]] == ["f-1"]
    priced = dataclasses.replace(new, price_blend=0.11)
    e = Engine(universe([old, priced], TODAY), cfg)
    assert {r.slug for r in e.field(TODAY).active} == {"f-2"}


def test_two_entrant_tier_is_graded_not_binary(cfg):
    a = release("a-1", "a", D(2026, 8, 1), "A", [(50, 10.0)], 10.0)
    b = release("b-1", "b", D(2026, 8, 1), "B", [(49, 10.5)], 10.0)
    e = Engine(universe([a, b], TODAY), cfg)
    slots = e.tier_scores(e.field(TODAY), "frontier")
    assert 0.3 < slots["b"].score < 0.5 < slots["a"].score < 0.7


def test_scope_reason_explains_why_a_lab_is_not_ranked(cfg):
    fresh = release("fresh", "a", D(2026, 8, 1), "A", [(30, 2)], 2)
    stale = release("stale", "b", D(2025, 6, 1), "B", [(30, 2)], 2)
    unpriced = release("unpriced", "c", D(2026, 8, 1), "C", [(30, None)], None)
    e = Engine(universe([fresh, stale, unpriced], TODAY), cfg)
    assert e.scope_reason("a", TODAY) is None
    assert e.scope_reason("b", TODAY) is None
    assert e.scope_reason("c", TODAY) == "unpriced"
    assert e.scope_reason("nobody", TODAY) == "no_release"
    assert {lab for lab in "abc" if e.in_scope(lab, TODAY)} == {"a", "b"}


def test_lab_stays_ranked_between_releases_after_its_lineup_expires(cfg):
    first = D(2025, 6, 1)
    second = D(2026, 8, 1)
    old = release("lab-1", "lab", first, "Line", [(30, 2)], 2)
    new = release("lab-2", "lab", second, "Line", [(35, 2)], 2)
    e = Engine(universe([old, new], TODAY), cfg)
    gap = second - dt.timedelta(days=1)
    assert e.score_all(first - dt.timedelta(days=1)) == []
    assert e.score_all(first)[0].health > 0
    assert e.field(gap).active == ()
    assert e.score_all(gap)[0].health == 0
    assert e.score_all(second)[0].health > 0


def test_lineup_weights_a_tier_win_by_capability(cfg):
    """Winning a cheap tier with a weak model is worth less than the same win at the frontier."""
    top = release("top-1", "top", D(2026, 8, 1), "T", [(60, 10)], 10.0)
    tiny = release("tiny-1", "tiny", D(2026, 8, 1), "S", [(30, 0.1)], 0.1)
    e = Engine(universe([top, tiny], TODAY), cfg)
    f = e.field(TODAY)
    (strong,), (weak,) = e.lineup("top", f)[1], e.lineup("tiny", f)[1]
    floor = cfg.m("lineup")["capability_floor"]
    assert strong.capability == 1.0
    assert weak.capability == floor + (1 - floor) * 0.5
    assert e.lineup("top", f)[0] / strong.score > e.lineup("tiny", f)[0] / weak.score


def test_tier_slot_is_the_release_with_the_best_weighted_score(cfg):
    top = release("top-1", "top", D(2026, 8, 1), "T", [(60, 10)], 10.0)
    rival = release("r-1", "rival", D(2026, 8, 1), "R", [(35, 0.5)], 0.5)
    cheap = release("a-1", "a", D(2026, 8, 1), "Nano", [(20, 0.01)], 0.05)
    for iq in (15, 25, 36, 45):
        extra = release("a-2", "a", D(2026, 8, 2), "Flash", [(iq, 0.6)], 0.6)
        e = Engine(universe([top, rival, cheap, extra], TODAY), cfg)
        f = e.field(TODAY)
        slot = e.tier_scores(f, "small")["a"]
        alone = e.tier_scores(f, "small", force=cheap)["a"]
        assert slot.score * slot.capability >= alone.score * alone.capability
