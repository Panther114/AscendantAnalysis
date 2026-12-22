import type { Metadata } from "next";

import { HealthChart } from "@/components/charts/HealthChart";
import { ReleaseList } from "@/components/ReleaseList";
import { Card, Delta, InfoNote, LabLink, LabLogo, MoreLink, PageHeader } from "@/components/ui";
import { cost, history, labNames, labs, leaderboard, meta, rankedLabs, releases, weekChange } from "@/lib/data";
import { fmtDate, fmtHealth } from "@/lib/format";
import { labColor } from "@/lib/palette";
import { bestPlan, usdTask } from "@/lib/plans";
import { byImpact, daysBefore, releaseHistory } from "@/lib/release-history";
import type { CostModel } from "@/lib/types";

export const metadata: Metadata = { title: { absolute: "Ascendant Analysis: AI lab standings and model costs" } };

const WINDOW_DAYS = 60;
const ROWS = 10;

/** Highest-scoring variant of each current release, best first. */
function flagships(): CostModel[] {
  const heads = new Map<string, CostModel>();
  for (const m of cost.models) if (m.intelligence > (heads.get(m.release)?.intelligence ?? -1)) heads.set(m.release, m);
  return [...heads.values()].sort((a, b) => b.intelligence - a.intelligence || a.cost_per_task - b.cost_per_task);
}

export default function Home() {
  const ranked = rankedLabs();
  const start = Math.max(0, history.dates.findIndex((d) => d >= "2026-01-01"));
  const records = releaseHistory(releases, labNames(), ranked, meta.snapshot_date);
  const strongest = records.filter((r) => r.impact && !r.debut && r.date > daysBefore(meta.snapshot_date, WINDOW_DAYS)).sort(byImpact).slice(0, ROWS - 1);

  return (
    <div>
      <PageHeader title="AI lab standings and model costs" note={`Data of ${fmtDate(meta.snapshot_date)}`}>
        Daily rankings of AI labs by the strength of their model lineups, the effect of each new release, and the cost of each model at
        API prices and through coding plans.
      </PageHeader>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Lab standings" icon="trophy" hue="amber" subtitle="Health from 0 to 100, with the change over 7 days" action={<MoreLink href="/leaderboard/">All {leaderboard.length} labs</MoreLink>}>
          <ol className="-my-1">
            {leaderboard.slice(0, 11).map((s) => (
              <li key={s.lab} className="flex items-center gap-2.5 border-b border-rule-soft py-1 text-sm last:border-0">
                <span className="tabular w-5 text-right text-ink-3">{s.rank}</span>
                <LabLink lab={s.lab} size={18} className="flex-1 font-medium" />
                <span aria-hidden="true" className="hidden h-2 w-32 bg-sunken sm:block">
                  <span className="block h-full" style={{ width: `${s.health}%`, background: labColor(s.lab) }} />
                </span>
                <span className="tabular w-11 text-right font-medium">{fmtHealth(s.health)}</span>
                <span className="w-12 text-right text-xs"><Delta value={weekChange(s)?.health} /></span>
              </li>
            ))}
          </ol>
        </Card>

        <Card title="Cost per task of the strongest models" icon="coin" hue="green" subtitle="One Intelligence Index task at API prices and through the best coding plan" action={<MoreLink href="/cost/">Costs and plans</MoreLink>}>
          <table className="-my-1 w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-rule text-left text-xs text-ink-3">
                <th className="py-1 font-normal">Model</th>
                <th className="px-2 py-1 text-right font-normal">Index</th>
                <th className="px-2 py-1 text-right font-normal">API</th>
                <th className="py-1 pl-2 text-right font-normal">Plan</th>
              </tr>
            </thead>
            <tbody>
              {flagships().slice(0, ROWS).map((m) => {
                const p = bestPlan(m, cost.plans);
                return (
                  <tr key={m.release} className="border-b border-rule-soft last:border-0">
                    <td className="max-w-0 w-full py-1">
                      <span className="flex items-center gap-2.5">
                        <LabLogo lab={m.lab} size={18} />
                        <span className="min-w-0 sm:flex sm:items-baseline sm:gap-2">
                          <span className="block truncate font-medium sm:shrink-0">{m.release_name}</span>
                          <span className="block truncate text-xs text-ink-3">{p ? `${p.plan.product} ${p.plan.plan}` : "No plan found"}</span>
                        </span>
                      </span>
                    </td>
                    <td className="tabular px-2 py-1 text-right">{m.intelligence.toFixed(0)}</td>
                    <td className="tabular px-2 py-1 text-right text-ink-2">{usdTask(m.cost_per_task)}</td>
                    <td className="tabular py-1 pl-2 text-right font-medium">{p ? usdTask(p.cost) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>

        <Card title={`Highest-impact releases, past ${WINDOW_DAYS} days`} icon="bolt" hue="orange" subtitle="Points each release added to its lab's health by itself" action={<MoreLink href="/releases/">All releases</MoreLink>}>
          <ReleaseList rows={strongest} />
          <InfoNote>Labs ranked for the first time are left out, since their first release is counted from zero.</InfoNote>
        </Card>

        <Card title="Latest releases" icon="rocket" hue="blue" subtitle="Newest first, with the same measure" action={<MoreLink href="/releases/?sort=date">By date</MoreLink>}>
          <ReleaseList rows={records.slice(0, ROWS)} />
        </Card>
      </div>

      <Card className="mt-3" title="Lab health in 2026" icon="trend" hue="violet" subtitle="Each day scored using only the models released by then" action={<MoreLink href="/trends/">Full history</MoreLink>}>
        <HealthChart
          dates={history.dates.slice(start)}
          series={ranked.map((lab) => ({ lab, name: labs[lab].name, values: history.labs[lab].health.slice(start) }))}
          initial={ranked.slice(0, 5)}
        />
      </Card>
    </div>
  );
}
