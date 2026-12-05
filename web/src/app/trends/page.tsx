import type { Metadata } from "next";

import { ColumnChart } from "@/components/charts/ColumnChart";
import { MetricHistory } from "@/components/charts/MetricHistory";
import { Card, InfoNote, PageHeader } from "@/components/ui";
import { history, labName, labs, leaderboard, meta, rankedLabs, releases, unrankedLabs } from "@/lib/data";
import { fmtDate } from "@/lib/format";
import { leaderSpans, raceEvents, SURGE_POINTS } from "@/lib/race";

export const metadata: Metadata = { title: "Trends" };

export default function TrendsPage() {
  const ranked = rankedLabs();
  // Labs that were ranked earlier in the history but have since dropped off stay selectable, after the ranked ones.
  const former = unrankedLabs().filter(({ lab, meta: m }) => m.last_ranked && history.labs[lab]).map(({ lab }) => lab);
  const shown = [...ranked, ...former];
  const leaders = leaderSpans(history, labName);
  const runnersUp = [leaderSpans(history, labName, 1), leaderSpans(history, labName, 2)];
  const events = raceEvents(history, releases, labName);
  const n = history.dates.length;
  const firstRecorded = history.dates[Math.max(0, history.recorded.indexOf(1))];
  const idx13 = Math.max(0, n - 92);
  const changes = leaderboard
    .map((s) => {
      const then = history.labs[s.lab]?.health[idx13] ?? null;
      return { lab: s.lab, d: then == null ? null : s.health - then, then };
    })
    .filter((r): r is { lab: string; d: number; then: number } => r.d != null);
  // Only genuine movers: a lab that fell must never appear under "Rising" (and vice versa).
  const risers = changes.filter((r) => r.d >= 0.05).sort((a, b) => b.d - a.d);
  const fallers = changes.filter((r) => r.d <= -0.05).sort((a, b) => a.d - b.d);

  return (
    <div className="rise">
      <PageHeader eyebrow="Lab Index · Trends" title="Health over time">
        Every day is scored using only the models released by then, on one Intelligence Index version (v{meta.index_version}).
        From {fmtDate(firstRecorded)} each day is scored from that day&apos;s own snapshot and then frozen: it does not change when
        Artificial Analysis later re-measures prices, speeds or cost per task. Earlier days are reconstructed from the {fmtDate(firstRecorded)} snapshot.
        Models Artificial Analysis has not rescored on that version carry a flagged estimate mapped from their previous-version score.
      </PageHeader>

      <Card title="Daily replay" keyColor="blue" subtitle={`${ranked.length} ranked labs and ${former.length} formerly ranked · your selection is kept when you switch metric`}>
        <MetricHistory
          dates={history.dates}
          initial={ranked.slice(0, 5)}
          leaders={leaders}
          runnersUp={runnersUp}
          events={events}
          labs={shown.map((lab) => ({
            lab,
            name: labs[lab].name,
            metrics: {
              health: history.labs[lab].health,
              leadership: history.labs[lab].leadership,
              lineup: history.labs[lab].lineup,
              momentum: history.labs[lab].momentum,
              freshness: history.labs[lab].freshness,
            },
          }))}
        />
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-3">
          <span className="text-ink-2">{events.length} releases moved the race:</span>
          <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-6 rounded-full bg-ink" /> took #1 in health</span>
          <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-6 rounded-full border border-ink-2" /> entered the top 3</span>
          <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-6 rounded-full border border-rule" /> surged {SURGE_POINTS}+ points in a day into the top 8</span>
          <span>· hover a release for details · the bands above show the #1, #2 and #3 labs each day</span>
        </p>
        <InfoNote>
          History starts {fmtDate(history.dates[0])}. Before that, many now-deprecated models lack prices and speeds in the source
          data, which would make tiers and cost leads unreliable. A lab&apos;s line starts with its first qualifying priced release and continues through inactivity. A day is restated only
          when the methodology or the Intelligence Index major version changes.
        </InfoNote>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Rising" keyColor="green" subtitle={`Labs whose health rose over 13 weeks (${risers.length}) · points`}>
          {risers.length ? (
            <ColumnChart data={risers.map((r) => ({ lab: r.lab, value: r.d, detail: `from ${r.then.toFixed(1)}` }))} format={(v) => `+${v.toFixed(1)}`} />
          ) : (
            <p className="text-sm text-ink-2">No lab rose over this period.</p>
          )}
        </Card>
        <Card title="Falling" keyColor="orange" subtitle={`Labs whose health fell over 13 weeks (${fallers.length}) · points`}>
          {fallers.length ? (
            <ColumnChart data={fallers.map((r) => ({ lab: r.lab, value: -r.d, detail: `from ${r.then.toFixed(1)}` }))} format={(v) => `−${v.toFixed(1)}`} />
          ) : (
            <p className="text-sm text-ink-2">No lab fell over this period.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
