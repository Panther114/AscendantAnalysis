# Ascendant Analysis

Rankings of AI labs, the impact of each model release, and model costs, built from [Artificial Analysis](https://artificialanalysis.ai) data:

- **Lab rankings:** a deterministic health index for AI labs: how strong, competitive and current each
  lab's model lineup is against its rivals.
- **Releases:** the change each release made to its lab's health, measured separately for releases
  launched on the same day.
- **Costs and plans:** Artificial Analysis's Intelligence vs. cost-per-task chart, with a switch that
  re-prices every model through the best coding-plan subscription that serves it (Claude Code,
  Codex, OpenCode Go, GLM Coding Plan, ...), plus a catalog of every plan's price, subsidy, lineup,
  limits and sources.

![Overview](docs/screenshots/home.png)

| Costs at API prices | Costs through coding plans |
|---|---|
| ![API prices](docs/screenshots/cost.png) | ![Coding plans](docs/screenshots/cost-plans.png) |

| Lab standings | Lab page |
|---|---|
| ![Leaderboard](docs/screenshots/leaderboard.png) | ![Anthropic](docs/screenshots/lab-anthropic.png) |

```
pipeline/   Python: ingest → normalize → score → replay → export (uv)
web/        Next.js static site that renders the exported JSON
config/     methodology.v1.yaml (every constant), labs, overrides, perception reference,
            coding_plans.yaml (hand-reviewed coding-plan subsidies, with sources)
data/       content-hashed snapshots, plans/check.json (latest plan audit), all committed
update.ps1  local refresh: snapshot → test → export → commit → push
.github/    workflow: twice-daily snapshot → test → export → commit → build → GitHub Pages
```

## Intelligence Index version

All scores use one Artificial Analysis Intelligence Index version (`index.version` in
`config/methodology.v1.yaml`, currently v5). AA rescores models on every major version and, for v5,
has rescored only part of its catalogue. A model's own older-version score is never used as if it were
current; snapshots record their `index_version`, carried-over deprecated models lose index-scale
fields when the version changes, and a snapshot on another version is rejected at load.

Models not yet rescored carry an **estimated** score (flagged `estimated`, shown with `*`): a
quadratic map from their last previous-version score (`index.bridge.snapshot`), fitted on the models
scored on both versions, scaled by a relative lab offset shrunk by n / (n + 2). Leave-one-out error is about 3
index points. Estimated models have no measured cost per task (it is imputed) and are replaced by
AA's own scores as they appear. Models that never had a score are left out.

## How the index works

`Health = 100 · Core · Momentum · Freshness`

- **Leadership:** lead over the best rival on intelligence, near-frontier cost efficiency,
  value-zone cost and speed (frontier ownership on a 1-point capability grid). Winning one axis
  is enough to score well.
- **Lineup:** each lab's best-scoring release per tier (frontier / mid / small, by the release's own blended
  price against fixed cut-offs), scored against rivals on intelligence, value residual and speed.
  Each tier score is weighted by the release's index relative to the frontier (×0.5–1.0), so winning
  the small tier counts for less than winning the frontier.
  A tier the lab has no release in counts half its best weighted tier score, so pricing every model below
  the frontier cut-off is not penalised as if the lab had no strong model.
- **Core:** a soft-max of the two, so a specialist that wins its niche can still be healthy.
- **Momentum (×0.75–1.25):** the trend in at-release competitiveness between successive
  releases of the same product line.
- **Freshness (×0.7–1.0):** decays with a 45-day half-life after a 21-day grace period since
  the last *material* release.

A lab stays ranked from its first qualifying scored, priced release. Releases still age out of
the competitive field, and a lab with no active models has zero health until it ships again.

**Release impact** (`impact.py`): launch day is rescored with and without each release, using only the
models released by then. Releases a lab ships on one day, plus the rivals' releases of that day, share
the change by Shapley value, so the impacts add up exactly to the combined effect. Solo effect, rank
with and without the release, and the effect on rivals are exported next to it (`releases.json`).

The full write-up is on the site's Methodology page.

## Costs and plans

- **Models:** every current model variant with a measured cost per Intelligence Index task (from the
  same leaderboard snapshot), one dot per reasoning effort.
- **Subsidy** of plan *p* for model *m* = API-equivalent value of *p*'s monthly allowance for *m* ÷
  *p*'s monthly price. Cost through a plan = API cost per task ÷ the best eligible plan's subsidy.
  "Best" ranks by multiplier × a confidence weight (official/measured 1.0, derived 0.85, estimate 0.6,
  unknown 0.5), so a generic derived figure cannot win just by being bigger; the raw multiplier is shown.
  Only plans at **$10/month or more** count, and a plan only reprices models in its own lineup.
- **Data:** `config/coding_plans.yaml` is reviewed by hand and **never updated automatically**. Each
  plan cites dated sources and says how its multiplier was derived (official / measured / derived /
  estimate). Per-model multipliers are kept where they differ (OpenCode Go's per-model caps, Claude
  Fable's separate cap, GLM's credit weights, ...). Every plan has one committed number per model;
  `range` records the spread between independent sources and is shown next to it. Tiers the provider scales linearly with price share one multiplier, so
  a stated tier ratio (e.g. "5× Pro at 5× the price") is kept exactly.
- **New releases:** plans with `carry_forward: true` pass a model's multiplier on to its successor in
  the same product line, one confidence step lower (an estimate stays an estimate) and marked as carried over, until a review.
- **Audit:** `uv run ascendant plans-check` (in CI on each scheduled run, non-blocking) compares the pinned values with
  Devforth's crowd-measured limits (`devforth_baseline` = what Devforth showed at review time), probes
  every source URL and flags plans not re-verified for 90 days. Flags appear as workflow annotations
  and on the site; a person decides what to change.

## Run it

```bash
cd pipeline
uv sync
uv run ascendant ingest        # needs AA_API_KEY (env var or ../.env)
uv run ascendant score         # print today's table
uv run ascendant verify        # determinism gate (shuffled inputs → identical hashes)
uv run ascendant plans-check   # audit coding-plan data (network; never edits it)
uv run ascendant export        # writes web/public/data/*.json
uv run ascendant ledger-rebuild # regenerate data/history/ledger.json from all snapshots
uv run pytest
```

```bash
cd web
npm ci
npm run dev                    # http://localhost:3000
npm run build                  # static site in web/out
```

## Deploy on GitHub Pages

The site is fully static and the scored data is committed (`web/public/data`), so hosting needs
no server and no key. One workflow, `.github/workflows/site.yml`, does everything for free:

- **Twice daily (06:17 and 18:17 Singapore time) or manual run:** fetch a snapshot, test, verify determinism, export,
  commit the data if it changed, build the site and deploy it to Pages.
- **Push to `main`** (code, config or data): rebuild and deploy, without fetching.

One-time setup:

1. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
2. **Settings → Secrets and variables → Actions → New repository secret:** `AA_API_KEY`.
3. Run it once: **Actions → Update and deploy → Run workflow.**

The site is served at `https://<user>.github.io/<repo>/`; the workflow builds with that base
path. For a custom domain or a `<user>.github.io` repo, add the repository variable
`PAGES_BASE_PATH` = `/`.

Scheduled workflows are disabled by GitHub after 60 days without repository activity; the daily
data commit counts as activity, so this only matters if the API fetch keeps failing.

## Updating the data by hand

```powershell
./update.ps1             # fetch today's snapshot, test, verify, export, build, commit, push
./update.ps1 -NoPush     # same, but don't push
./update.ps1 -NoFetch    # rescore the latest snapshot (e.g. after a config change)
```

Fetching needs `AA_API_KEY` locally (env var or a git-ignored `.env`). The push triggers the
workflow, which redeploys the site.

## History ledger

Each day's result is scored once, from that day's snapshot, and written to `data/history/ledger.json`
(one line per day). A day strictly before the latest snapshot is never rescored, so a past rank
cannot move when Artificial Analysis re-measures prices, speeds or cost per task (which it does
continuously). Days with no stored result (before the first snapshot, or a skipped run) are
reconstructed from the current snapshot and marked as such in `history.json` (`recorded`). The ledger
is restated, in full, only when `methodology.version` or the Intelligence Index major version changes.
`uv run ascendant ledger-rebuild` regenerates it from every stored snapshot, oldest first (the same
fold the daily run performs); run it after a methodology bump.

## Determinism

Scoring is a pure function of (snapshot, config): pure-Python arithmetic, stable tie-breaks,
6-dp rounding at stage boundaries, and no wall-clock time. `ascendant verify` rebuilds the
export three times, twice with shuffled input order, and fails unless the hashes match; the
update script refuses to publish otherwise. Changing any constant means bumping
`methodology.version`.

Data: Artificial Analysis (attribution required by their API terms).
