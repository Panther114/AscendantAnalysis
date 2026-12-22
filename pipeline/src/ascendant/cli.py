from __future__ import annotations

import argparse
import datetime as dt
import json
import random
import sys
from pathlib import Path

from ascendant import config, export, normalize, replay
from ascendant import ledger as ledger_mod
from ascendant.ingest import plans_check, snapshot
from ascendant.paths import LEDGER, SNAPSHOTS, WEB_DATA
from ascendant.scoring import Engine


def _snapshot_dir(arg: str | None) -> Path:
    return SNAPSHOTS / arg if arg else snapshot.latest()


def _universe(arg: str | None, shuffle_seed: int | None = None):
    manifest, api, board = snapshot.load(_snapshot_dir(arg))
    if shuffle_seed is not None:  # determinism check: input order must not matter
        rng = random.Random(shuffle_seed)
        rng.shuffle(api["data"])
        rng.shuffle(board["models"])
        rng.shuffle(board["releases"])
    cfg = config.load()
    legacy = snapshot.legacy_api(cfg)
    return manifest, normalize.build(manifest, api, board, cfg, legacy,
                                     snapshot.known_groups(cfg)), cfg, (api, board)


def cmd_ingest(args: argparse.Namespace) -> None:
    date = dt.date.fromisoformat(args.date) if args.date else None
    print(f"snapshot written: {snapshot.take(date)}")


def cmd_score(args: argparse.Namespace) -> None:
    _, u, cfg, _ = _universe(args.snapshot)
    date = dt.date.fromisoformat(args.date) if args.date else u.snapshot_date
    stored = ledger_mod.usable(ledger_mod.load(LEDGER), cfg.version, u.index_version)
    ranked = {lab for day, entry in stored.days.items() if day < date.isoformat()
              for lab in entry["labs"]}
    scores = Engine(u, cfg).score_all(date, ranked)
    print(f"Ascendant Health Index  methodology {cfg.version}  as of {date}\n")
    print(f"{'#':>3} {'lab':24} {'health':>6}  {'band':11} {'FL':>5} {'LS':>5} {'M':>5} {'F':>5}")
    for i, s in enumerate(scores[: args.top], 1):
        name = u.labs[s.lab].name
        print(f"{i:>3} {name:24} {s.health:6.1f}  {s.band:11} {s.leadership:5.2f} "
              f"{s.lineup:5.2f} {s.momentum:5.2f} {s.freshness_multiplier:5.2f}")


def cmd_export(args: argparse.Namespace) -> None:
    manifest, u, cfg, raw = _universe(args.snapshot)
    stored = ledger_mod.load(LEDGER)
    built = export.build(u, cfg, manifest, with_sensitivity=not args.fast, raw=raw, ledger=stored)
    out = Path(args.out) if args.out else WEB_DATA
    export.write(built.files, out)
    h = json.loads(built.files["manifest.json"])["hash"]
    print(f"exported {len(built.files)} files to {out}  hash {h}")
    _save_ledger(built.ledger, stored, u.snapshot_date, args)


def _save_ledger(new: ledger_mod.Ledger, stored: ledger_mod.Ledger | None,
                 snap: dt.date, args: argparse.Namespace) -> None:
    """Persists the ledger, unless this run must not move it.

    An export to another directory, or of a snapshot older than the ledger's last day, would
    otherwise overwrite closed days (or the live day) with older data.
    """
    if args.out:
        return
    last = stored.last_day() if stored and (stored.methodology, stored.index_version) == (
        new.methodology, new.index_version) else None
    if last is not None and snap.isoformat() < last:
        print(f"ledger left as is: snapshot {snap} is older than its last day {last}")
        return
    if stored is not None and (stored.methodology, stored.index_version) != (
            new.methodology, new.index_version):
        print(f"ledger restated: methodology {stored.methodology} / index v{stored.index_version}"
              f" -> {new.methodology} / v{new.index_version}")
    ledger_mod.write(new, LEDGER)
    print(f"ledger: {len(new.days)} days, last {new.last_day()}")


def cmd_ledger_rebuild(args: argparse.Namespace) -> int:
    """Rebuilds the ledger from every stored snapshot, oldest first.

    Each snapshot closes the days before it with what it knew and scores the days no earlier
    snapshot held: the same fold the daily run performs. Snapshots on another Intelligence
    Index version are skipped. This restates the ledger; use it after a methodology change.
    """
    cfg = config.load()
    legacy, groups = snapshot.legacy_api(cfg), snapshot.known_groups(cfg)
    led = None
    used = 0
    for d in sorted(p for p in SNAPSHOTS.iterdir() if (p / "manifest.json").exists()):
        manifest, api, board = snapshot.load(d)
        try:
            u = normalize.build(manifest, api, board, cfg, legacy, groups)
        except ValueError as e:
            print(f"skip {d.name}: {e}")
            continue
        series = replay.run(Engine(u, cfg), ledger_mod.usable(led, cfg.version, u.index_version))
        led = series.ledger
        used += 1
    if led is None:
        print("no usable snapshot")
        return 1
    ledger_mod.write(led, LEDGER)
    print(f"ledger rebuilt from {used} snapshots: {len(led.days)} days, last {led.last_day()}")
    return 0


def cmd_verify(args: argparse.Namespace) -> int:
    hashes = []
    stored = ledger_mod.load(LEDGER)  # read-only here: the same input for all three builds
    for seed in (None, 1, 2):
        manifest, u, cfg, raw = _universe(args.snapshot, seed)
        files = export.build(u, cfg, manifest, with_sensitivity=False, raw=raw,
                             ledger=stored).files
        hashes.append(json.loads(files["manifest.json"])["hash"])
    ok = len(set(hashes)) == 1
    print(("OK" if ok else "FAIL") + f": export hashes {hashes}")
    return 0 if ok else 1


def cmd_plans_check(args: argparse.Namespace) -> int:
    result = plans_check.run()
    plans_check.write(result)
    flagged = [p for p in result["plans"] if p["flags"]]
    df = result["devforth"]
    print(f"coding plans checked {result['checked']}: devforth "
          f"{'unavailable: ' + df['error'] if df['error'] else str(df['plans']) + ' plans'}, "
          f"{result['sources']['unreachable']}/{result['sources']['total']} sources unreachable")
    for p in flagged:  # GitHub Actions turns these into annotations
        print(f"::warning title=coding plan {p['id']}::" + "; ".join(p["flags"]))
    return 1 if args.strict and flagged else 0


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="ascendant", description="Ascendant Analysis pipeline")
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("ingest", help="fetch AA API + leaderboard into a dated snapshot")
    s.add_argument("--date", help="override snapshot date (YYYY-MM-DD)")
    s.set_defaults(fn=cmd_ingest)

    s = sub.add_parser("score", help="print the Health Index table")
    s.add_argument("--snapshot", help="snapshot directory name (default: latest)")
    s.add_argument("--date", help="as-of date (default: snapshot date)")
    s.add_argument("--top", type=int, default=25)
    s.set_defaults(fn=cmd_score)

    s = sub.add_parser("export", help="write site JSON")
    s.add_argument("--snapshot")
    s.add_argument("--out", help=f"output directory (default: {WEB_DATA})")
    s.add_argument("--fast", action="store_true", help="skip sensitivity analysis")
    s.set_defaults(fn=cmd_export)

    s = sub.add_parser("ledger-rebuild", help="rebuild the daily history ledger from all snapshots")
    s.set_defaults(fn=cmd_ledger_rebuild)

    s = sub.add_parser("verify", help="determinism gate: identical output under shuffled input")
    s.add_argument("--snapshot")
    s.set_defaults(fn=cmd_verify)

    s = sub.add_parser("plans-check", help="audit coding_plans.yaml against Devforth + probe sources")
    s.add_argument("--strict", action="store_true", help="exit 1 when any plan is flagged")
    s.set_defaults(fn=cmd_plans_check)

    args = p.parse_args(argv)
    return args.fn(args) or 0


if __name__ == "__main__":
    sys.exit(main())
