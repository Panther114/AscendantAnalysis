"""Regenerates tests/golden/health.json from the latest closed snapshot (top 15 labs).

Today's snapshot (UTC) is skipped: a second ingest on the same day overwrites it.
"""

import datetime as dt
import json
from pathlib import Path

from ascendant import config, normalize
from ascendant.ingest import snapshot
from ascendant.paths import SNAPSHOTS
from ascendant.scoring import Engine

today = dt.datetime.now(dt.UTC).date().isoformat()
path = max(p for p in SNAPSHOTS.iterdir() if p.name < today and (p / "manifest.json").exists())
manifest, api, board = snapshot.load(path)
cfg = config.load()
u = normalize.build(manifest, api, board, cfg, snapshot.legacy_api(cfg),
                        snapshot.known_groups(cfg))
scores = Engine(u, cfg).score_all(u.snapshot_date)[:15]
out = Path(__file__).parent / "golden" / "health.json"
out.parent.mkdir(exist_ok=True)
out.write_text(
    json.dumps(
        {"snapshot": path.name, "methodology": cfg.version,
         "health": {s.lab: s.health for s in scores}},
        indent=2,
    ) + "\n",
    encoding="utf-8",
)
print(f"wrote {out}")
