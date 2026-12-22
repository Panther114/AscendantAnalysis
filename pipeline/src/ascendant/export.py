"""Exports the scored universe as versioned, canonical JSON for the website.

Everything here is a pure function of (snapshot, config): no wall-clock time, sorted keys,
fixed float rounding, so the same inputs produce byte-identical files.
"""

from __future__ import annotations

import copy
import dataclasses
import hashlib
import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ascendant import impact, plans, stats
from ascendant import ledger as ledger_mod
from ascendant.config import Config
from ascendant.field import TIERS
from ascendant.ledger import Ledger
from ascendant.normalize import Lab, Universe
from ascendant.replay import Series
from ascendant.replay import run as run_replay
from ascendant.scoring import Engine, LabScore

SCHEMA_VERSION = 1


def _dump(obj: Any) -> bytes:
    return (json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(",", ":")) + "\n").encode()


def _lab_payload(s: LabScore) -> dict:
    return dataclasses.asdict(s)


def _ownership(engine: Engine, date) -> dict:
    """Cheapest model reaching each capability level (frontier max minus 0..value_zone end)."""
    f = engine.field(date)
    lc = engine.cfg.m("leadership")
    top = f.frontier_intelligence
    costed = [v for v in f.variants() if v.cost is not None]
    levels = []
    g = 0.0
    while g <= lc["value_zone"][1] + 1e-9:
        lvl = top - g
        reach = sorted((v for v in costed if v.intelligence >= lvl), key=lambda v: (v.cost, v.slug))
        owner = reach[0] if reach else None
        runner = next((v for v in reach if owner and v.lab != owner.lab), None)
        levels.append({
            "gap": stats.rnd(g),
            "level": stats.rnd(lvl),
            "owner": owner.lab if owner else None,
            "variant": owner.slug if owner else None,
            "cost": owner.cost if owner else None,
            "runner_up": runner.lab if runner else None,
            "runner_up_cost": runner.cost if runner else None,
            "margin": stats.rnd(math.log(runner.cost / owner.cost)) if runner else None,
            "zone": "efficiency" if g <= lc["efficiency_zone"][1] else "value",
        })
        g += lc["level_step"]
    return {"frontier": top, "levels": levels}


def _field_payload(engine: Engine, date, ranked: set[str]) -> dict:
    f = engine.field(date)
    rels = []
    for r in f.active:
        rels.append({
            "slug": r.slug,
            "name": r.name,
            "lab": r.lab,
            "line": r.line,
            "date": r.date.isoformat(),
            "tier": f.tier.get(r.slug),
            "open_weights": r.open_weights,
            "price_blend": r.price_blend,
            "intelligence": r.intelligence,
            "variants": [
                {
                    "slug": v.slug,
                    "name": v.short_name,
                    "intelligence": v.intelligence,
                    "estimated": v.estimated,
                    "reasoning": v.reasoning,
                    "cost": v.cost,
                    "cost_per_task": v.cost_per_task,
                    "cost_per_task_imputed": v.cost_per_task_imputed,
                    "price_in": v.price_in,
                    "price_out": v.price_out,
                    "price_imputed": v.price_imputed,
                    "speed": v.speed,
                    "value_residual": stats.rnd(f.value_residual(v)),
                }
                for v in r.variants
            ],
        })
    tiers = {}
    for t in TIERS:
        slots = sorted(engine.tier_scores(f, t).items(), key=lambda kv: kv[1].rank)
        # Scores are computed against every rival; the list shows ranked labs only.
        shown = [(lab, s) for lab, s in slots if lab in ranked]
        tiers[t] = [
            {"lab": lab, "release": s.release, "variant": s.variant, "score": stats.rnd(s.score),
             "rank": i, "rank_overall": s.rank, "of_overall": s.of,
             "pct_intelligence": stats.rnd(s.pct_intelligence),
             "pct_value": stats.rnd(s.pct_value), "pct_speed": stats.rnd(s.pct_speed)}
            for i, (lab, s) in enumerate(shown, 1)
        ]
    return {
        "date": date.isoformat(),
        "frontier_intelligence": f.frontier_intelligence,
        "price_breaks": list(f.price_breaks),
        "value_coef": [stats.rnd(x) for x in f.value_coef],
        "releases": rels,
        "tiers": tiers,
    }


def _history_payload(series: Series) -> dict:
    """Per-lab daily series. `recorded[i]` is 1 when day i was scored from that day's own
    snapshot (frozen since), 0 when it was reconstructed from a later snapshot."""
    dates = [d.isoformat() for d, _ in series.days]
    labs: dict[str, dict[str, list]] = {}
    for i, (_, rows) in enumerate(series.days):
        for r in rows:
            row = labs.setdefault(r.lab, {k: [None] * len(dates) for k in
                                          ("health", "leadership", "lineup", "momentum",
                                           "freshness", "rank")})
            row["health"][i] = r.health
            row["leadership"][i] = r.leadership
            row["lineup"][i] = r.lineup
            row["momentum"][i] = r.momentum
            row["freshness"][i] = r.freshness_multiplier
            row["rank"][i] = r.rank
    return {"dates": dates, "recorded": [int(x) for x in series.recorded], "labs": labs}


def _lab_status(engine: Engine, series: Series, lab: str, today) -> dict:
    """Whether a lab is ranked today and, when not, why, plus its latest release and the span it
    was ranked, so a lab that dropped off the board stays findable on the site."""
    rs = [r for r in engine.by_lab.get(lab, []) if r.date <= today]
    latest = rs[-1] if rs else None  # by_lab is in (date, slug) order
    ranks = [(d.isoformat(), r.rank) for d, rows in series.days for r in rows if r.lab == lab]
    ranked = bool(ranks and ranks[-1][0] == today.isoformat())
    return {
        "ranked": ranked,
        "reason": None if ranked else engine.scope_reason(lab, today),
        "latest_release": None if latest is None else {
            "name": latest.name, "date": latest.date.isoformat(), "slug": latest.slug},
        "releases": len(rs),
        "last_ranked": ranks[-1][0] if ranks else None,
        "peak_rank": min((x for _, x in ranks), default=None),
    }


def _impact_payload(i: impact.Impact | None) -> dict | None:
    if i is None:
        return None
    return {k: v for k, v in dataclasses.asdict(i).items() if k != "release"}


def _release_index(engine: Engine, impacts: dict[str, impact.Impact] | None = None) -> dict:
    """Export the entire recorded release history, including releases before the replay (those
    have no impact, nor do releases of labs that were not ranked on the day)."""
    impacts = impacts or {}
    return {
        r.slug: {"name": r.name, "lab": r.lab, "date": r.date.isoformat(), "line": r.line,
                 "tier": engine.tiers.get(r.slug), "intelligence": r.intelligence,
                 "price_blend": r.price_blend, "open_weights": r.open_weights,
                 "price_imputed": any(v.price_imputed for v in r.variants),
                 "material": engine.at_release(r)[1],
                 "materiality_margin": (stats.rnd(margin) if (margin := engine.materiality_margin(r)) is not None else None),
                 "competitiveness": stats.rnd(engine.at_release(r)[0]),
                 "impact": _impact_payload(impacts.get(r.slug))}
        for r in engine.u.releases
    }


SENSITIVITY_PARAMS = [
    ("core", "max_weight"),
    ("lineup", "max_weight"),
    ("lineup", "w_intelligence"),
    ("lineup", "w_value"),
    ("lineup", "capability_floor"),
    ("leadership", "max_weight"),
    ("leadership", "tau_intelligence"),
    ("leadership", "tau_log_cost"),
    ("leadership", "speed_weight"),
    ("momentum", "span"),
    ("momentum", "tau_trend"),
    ("momentum", "recency_half_life_days"),
    ("freshness", "half_life_days"),
    ("freshness", "floor"),
]


def sensitivity(u: Universe, cfg: Config, base: list[LabScore], top_n: int = 15) -> dict:
    """Rank stability of today's top labs when each weight moves +/-20% (one at a time)."""
    ranked = {s.lab for s in base}
    labs = [s.lab for s in base[:top_n]]
    base_rank = {s.lab: i for i, s in enumerate(base, 1)}
    ranks: dict[str, list[int]] = {lab: [base_rank[lab]] for lab in labs}
    healths: dict[str, list[float]] = {s.lab: [s.health] for s in base[:top_n]}
    runs = []
    for section, key in SENSITIVITY_PARAMS:
        for factor in (0.8, 1.2):
            m = copy.deepcopy(cfg.methodology)
            val = m[section][key] * factor
            if section == "freshness" and key == "floor":
                val = min(val, 0.95)
            m[section][key] = val
            alt = dataclasses.replace(cfg, methodology=m)
            scores = Engine(u, alt).score_all(u.snapshot_date, ranked)
            pos = {s.lab: (i, s.health) for i, s in enumerate(scores, 1)}
            for lab in labs:
                ranks[lab].append(pos[lab][0])
                healths[lab].append(pos[lab][1])
            runs.append({"param": f"{section}.{key}", "factor": factor,
                         "top": [s.lab for s in scores[:5]]})
    return {
        "labs": [
            {"lab": lab, "rank": base_rank[lab], "rank_min": min(ranks[lab]),
             "rank_max": max(ranks[lab]), "health": healths[lab][0],
             "health_min": min(healths[lab]), "health_max": max(healths[lab])}
            for lab in labs
        ],
        "runs": runs,
    }


def perception_diff(scores: list[LabScore], series: Series, cfg: Config) -> list[dict]:
    by = {s.lab: s for s in scores}
    hist = _history_payload(series)
    out = []
    for lab, exp in (cfg.perception.get("expectations") or {}).items():
        s = by.get(lab)
        row = {"lab": lab, "note": exp.get("note"), "checks": []}
        if s is None:
            row["checks"].append({"check": "in scope", "expected": True, "actual": False,
                                  "ok": False})
            out.append(row)
            continue
        if "band" in exp:
            row["checks"].append({"check": "band", "expected": exp["band"], "actual": s.band,
                                  "ok": exp["band"] == s.band})
        if "trend" in exp:
            h = [x for x in hist["labs"][lab]["health"][-92:] if x is not None]
            delta = round(h[-1] - max(h), 1) if h else 0.0
            actual = "down" if delta <= -10 else ("up" if h and h[-1] - min(h) >= 10 else "flat")
            row["checks"].append({"check": "13-week trend", "expected": exp["trend"],
                                  "actual": actual, "detail": f"{delta:+.1f} vs 13-week high",
                                  "ok": exp["trend"] == actual})
        if "stale" in exp:
            stale = s.freshness < 0.5
            row["checks"].append({"check": "stale", "expected": exp["stale"], "actual": stale,
                                  "detail": f"{s.days_since_material} days since material release",
                                  "ok": exp["stale"] == stale})
        out.append(row)
    return out


@dataclass
class Export:
    files: dict[str, bytes]  # site data, keyed by file name
    ledger: Ledger  # the history ledger after this run; the caller decides whether to persist it


def build(u: Universe, cfg: Config, manifest: dict, with_sensitivity: bool = True,
          raw: tuple[dict, dict] | None = None, ledger: Ledger | None = None) -> Export:
    """Scores the universe and renders the site files.

    `ledger` is the stored daily history (None when there is none). It is continued when it was
    written under the same methodology and Intelligence Index version and restated otherwise.
    """
    engine = Engine(u, cfg)
    series = run_replay(engine, ledger_mod.usable(ledger, cfg.version, u.index_version))
    today = u.snapshot_date
    scores = series.today
    prev = series.days[-2][1] if len(series.days) > 1 else []
    prev_by = {r.lab: (r.rank, r.health) for r in prev}
    order = cfg.labs.get("palette_order") or []
    labs_meta = {}
    for lab in sorted({r.lab for _, rows in series.days for r in rows} | set(engine.by_lab)):
        detail = u.labs.get(lab) or Lab(lab, lab.replace("-", " ").title(), "#888888", None)
        labs_meta[lab] = {"name": detail.name, "aa_color": detail.color, "logo": detail.logo,
                          "slot": order.index(lab) + 1 if lab in order else None,
                          **_lab_status(engine, series, lab, today)}
    prev_rows = {r.lab: r for r in prev}
    board = []
    for i, s in enumerate(scores, 1):
        p = prev_by.get(s.lab)
        d = _lab_payload(s)
        d["rank"] = i
        d["prev_rank"] = p[0] if p else None
        d["prev_health"] = p[1] if p else None
        ps = prev_rows.get(s.lab)
        d["prev"] = None if ps is None else {
            "core": ps.core, "leadership": ps.leadership, "lineup": ps.lineup,
            "momentum": ps.momentum, "freshness_multiplier": ps.freshness_multiplier,
        }
        board.append(d)
    release_index = _release_index(engine, impact.run(engine, series.days[0][0]))
    files = {
        "meta.json": {
            "schema": SCHEMA_VERSION,
            "methodology": cfg.version,
            "snapshot_date": today.isoformat(),
            "snapshot_hash": manifest["hash"],
            "cost_model": u.cost_model,
            "index_version": u.index_version,
            "index_bridge": u.bridge,
            "counts": {"bridged_models": u.bridged, "unscored_models": u.unscored, "releases": len(u.releases), "labs_ranked": len(scores),
                       "variants": sum(len(r.variants) for r in u.releases)},
            "methodology_config": cfg.methodology,
            "attribution": "Data: Artificial Analysis (https://artificialanalysis.ai)",
        },
        "labs.json": labs_meta,
        "leaderboard.json": board,
        "releases.json": release_index,
        "history.json": _history_payload(series),
        "field.json": _field_payload(engine, today, {s.lab for s in scores}),
        "ownership.json": _ownership(engine, today),
        "perception.json": perception_diff(scores, series, cfg),
    }
    if raw is not None:
        files["cost.json"] = plans.build(raw[0], raw[1], cfg, u)
    if with_sensitivity:
        files["sensitivity.json"] = sensitivity(u, cfg, scores)
    out = {name: _dump(obj) for name, obj in files.items()}
    digest = hashlib.sha256(b"".join(hashlib.sha256(v).digest() for _, v in sorted(out.items())))
    out["manifest.json"] = _dump({
        "files": {k: hashlib.sha256(v).hexdigest() for k, v in sorted(out.items())},
        "hash": digest.hexdigest(),
        "snapshot_hash": manifest["hash"],
        "methodology": cfg.version,
    })
    return Export(out, series.ledger)


def write(files: dict[str, bytes], out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, data in files.items():
        (out_dir / name).write_bytes(data)
