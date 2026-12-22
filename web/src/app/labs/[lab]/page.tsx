import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ColumnChart } from "@/components/charts/ColumnChart";
import { HealthChart } from "@/components/charts/HealthChart";
import { ReleaseTimeline, type TimelinePoint } from "@/components/charts/ReleaseTimeline";
import { ReleaseList } from "@/components/ReleaseList";
import { Card, Delta, InfoNote, Meter, LabLogo, MoreLink } from "@/components/ui";
import { cost, field, history, labs, leaderboard, meta, releases, variantName, weekChange } from "@/lib/data";
import { bestPlan, fmtX, usdTask } from "@/lib/plans";
import type { CostModel } from "@/lib/types";
import { describeLead, recentReleases, changeDrivers } from "@/lib/explain";
import { AXIS_STYLE, Icon, TierTag } from "@/components/Icon";
import { AXIS_LABEL, fmtDate, fmtHealth, fmtMult, fmtPct, fmtSigned, TIER_LABEL } from "@/lib/format";
import { releaseHistory } from "@/lib/release-history";
import { labColor } from "@/lib/palette";

export function generateStaticParams() {
  return leaderboard.map((s) => ({ lab: s.lab }));
}

export async function generateMetadata(props: PageProps<"/labs/[lab]">): Promise<Metadata> {
  const { lab } = await props.params;
  return { title: labs[lab]?.name ?? lab };
}

export default async function LabPage(props: PageProps<"/labs/[lab]">) {
  const { lab } = await props.params;
  const s = leaderboard.find((x) => x.lab === lab);
  if (!s) notFound();
  const m = labs[lab];
  const idx = leaderboard.indexOf(s);
  const prevLab = idx > 0 ? leaderboard[idx - 1].lab : null;
  const nextLab = idx < leaderboard.length - 1 ? leaderboard[idx + 1].lab : null;
  const color = labColor(lab);
  const cfg = meta.methodology_config as Record<string, Record<string, number>>;
  const coreMw = cfg.core.max_weight;
  const drivers = changeDrivers(s);
  const recent = recentReleases(meta.snapshot_date);
  const h = history.labs[lab];
  const start = history.dates[0];
  const timeline: TimelinePoint[] = s.history
    .filter((p) => p.date >= start && releases[p.release])
    .map((p) => ({
      slug: p.release,
      name: releases[p.release].name,
      date: p.date,
      line: releases[p.release].line,
      tier: p.tier,
      competitiveness: p.competitiveness,
      material: p.material,
      intelligence: releases[p.release].intelligence,
    }));
  const heads = new Map<string, CostModel>();
  for (const cm of cost.models.filter((x) => x.lab === lab)) {
    const cur = heads.get(cm.release);
    if (!cur || cm.intelligence > cur.intelligence) heads.set(cm.release, cm);
  }
  const costRows = [...heads.values()].sort((a, b) => b.intelligence - a.intelligence).map((cm) => ({ m: cm, pick: bestPlan(cm, cost.plans) }));
  const active = field.releases.filter((r) => r.lab === lab).sort((a, b) => b.intelligence - a.intelligence);
  const impacts = releaseHistory(releases, {}, [], meta.snapshot_date).filter((r) => r.lab === lab && r.impact).slice(0, 8);
  const steps = [
    { label: "Leadership", value: s.leadership * 100, hue: "violet", note: "best-of + breadth over 4 axes" },
    { label: "Lineup", value: s.lineup * 100, hue: "teal", note: "best tier + breadth over 3 tiers" },
    { label: "Core", value: s.core * 100, note: `${coreMw}·max + ${(1 - coreMw).toFixed(2)}·mean`, strong: true, hue: "grey" },
    { label: "× Momentum", value: s.core * s.momentum * 100, hue: "amber", note: fmtMult(s.momentum) },
    { label: "× Freshness", value: Math.min(100, s.core * s.momentum * s.freshness_multiplier * 100), hue: "green", note: fmtMult(s.freshness_multiplier) },
  ];

  return (
    <div>
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-[13px] text-ink-3">
        <Link href="/labs/" className="hover:text-ink">Lab directory</Link>
        <span aria-hidden="true">/</span>
        <span className="text-ink-2">{m.name}</span>
        <span className="ml-auto flex gap-3">
          {prevLab && <Link href={`/labs/${prevLab}/`} className="hover:text-ink">← {s.rank - 1}. {labs[prevLab]?.name}</Link>}
          {nextLab && <Link href={`/labs/${nextLab}/`} className="hover:text-ink">{s.rank + 1}. {labs[nextLab]?.name} →</Link>}
        </span>
      </nav>
      <header className="mb-3 mt-1.5 flex flex-wrap items-center justify-between gap-x-7 gap-y-4">
        <div className="flex items-center gap-3">
          <LabLogo lab={lab} size={30} />
          <h1 className="display text-[24px] leading-tight sm:text-[27px]">{m.name}</h1>
        </div>
        <dl className="flex flex-wrap gap-x-7 gap-y-3 text-sm">
          {[
            ["Health", <span key="h">{fmtHealth(s.health)}</span>],
            ["Past 7 days", <Delta key="d" value={weekChange(s)?.health} />],
            ["Rank", `${s.rank} of ${leaderboard.length}`],
            ["Band", s.band],
            ["Active releases", active.length],
          ].map(([k, v]) => (
            <div key={k as string}>
              <dt className="text-xs text-ink-3">{k}</dt>
              <dd className="display text-[18px] leading-tight">{v}</dd>
            </div>
          ))}
        </dl>
      </header>

      <div className="grid gap-3 lg:grid-cols-[1.15fr_1fr]">
        <Card title="Score decomposition" icon="bars" hue="blue" subtitle="Health = 100 × core × momentum × freshness, limited to 0–100">
          <div className="space-y-2">
            {steps.map((st) => (
              <div key={st.label} className="grid grid-cols-[96px_1fr_52px] items-center gap-3">
                <span className={`text-[13px] ${st.strong ? "font-medium text-ink" : "text-ink-2"}`}>{st.label}</span>
                <div>
                  <Meter value={st.value} max={100} color={st.strong ? color : `var(--hue-${st.hue})`} height={st.strong ? 10 : 5} label={st.label} />
                  <p className="mt-1 text-xs text-ink-3">{st.note}</p>
                </div>
                <span className="display tabular text-right text-[16px] leading-none">{st.value.toFixed(1)}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-rule-soft pt-4 text-[13px]">
            <div>
              <p className="text-xs text-ink-3">Momentum trend</p>
              <p className="display tabular mt-1 text-[18px] leading-none">{fmtSigned(s.momentum_slope * 100, 1)}</p>
              <p className="mt-1 text-xs text-ink-2">points per release, vs. predecessor in the same product line</p>
            </div>
            <div>
              <p className="text-xs text-ink-3">Last material release</p>
              <p className="mt-1 font-medium">{s.last_material ? releases[s.last_material]?.name ?? s.last_material : "—"}</p>
              <p className="mt-0.5 text-xs text-ink-2">
                {s.days_since_material == null ? "none" : `${s.days_since_material} ${s.days_since_material === 1 ? "day" : "days"} ago`} · freshness {fmtPct(s.freshness)}
              </p>
            </div>
          </div>
        </Card>

        <Card title="Change since yesterday" icon="swap" hue="orange" subtitle="Split across the three factors of the score">
          {drivers.length ? (
            <ul className="space-y-2.5">
              {drivers.map((d) => (
                <li key={d.label} className="flex items-center justify-between text-sm">
                  <span className="text-ink-2">{d.label}</span>
                  <Delta value={d.delta} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-2">No change from yesterday.</p>
          )}
          <p className="mb-2 mt-4 text-xs text-ink-3">Material releases across the field, last 7 days</p>
          {recent.length ? (
            <ul className="divide-y divide-rule-soft text-sm">
              {recent.map((r) => (
                <li key={r.slug} className="flex items-center gap-2.5 py-2">
                  <LabLogo lab={r.lab} size={18} />
                  <span className={r.lab === lab ? "font-medium text-ink" : "text-ink-2"}>{r.name}</span>
                  <span className="tabular ml-auto text-xs text-ink-3">{fmtDate(r.date)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-2">None. Movement came from the lab&apos;s own clock (freshness) or momentum.</p>
          )}
        </Card>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Card title="Frontier leadership" icon="target" hue="violet" subtitle="Lead over the best rival on each axis; 50 is even">
          <div className="space-y-2.5">
            {s.leads.map((l) => (
              <div key={l.axis}>
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium">
                    <span className="inline-flex items-center gap-1.5"><Icon {...{ name: AXIS_STYLE[l.axis].icon, hue: AXIS_STYLE[l.axis].hue }} />{AXIS_LABEL[l.axis]}</span>
                    {l.weight !== 1 && <span className="ml-1 text-xs font-normal text-ink-3">(weight {l.weight})</span>}
                  </span>
                  <span className="display tabular text-[16px] leading-none">{l.score == null ? "—" : (l.score * 100).toFixed(0)}</span>
                </div>
                <div className="mt-1.5"><Meter value={l.score ?? 0} color={color} height={5} label={AXIS_LABEL[l.axis]} /></div>
                <p className="mt-1.5 text-xs text-ink-2">{describeLead(l)}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Lineup by tier" icon="layers" hue="teal" subtitle="Best active release per tier vs. rivals in that tier, weighted by how close it is to the frontier">
          <div className="space-y-2.5">
            {(["frontier", "mid", "small"] as const).map((t) => {
              const slot = s.tiers.find((x) => x.tier === t);
              return (
                <div key={t}>
                  <div className="flex items-baseline justify-between">
                    <TierTag tier={t} />
                    <span className="display tabular text-[16px] leading-none">{slot ? (slot.score * 100).toFixed(0) : "—"}</span>
                  </div>
                  {slot ? (
                    <>
                      <div className="mt-1.5"><Meter value={slot.score} color={color} height={5} label={`${t} tier score`} /></div>
                      <p className="mt-1.5 text-xs text-ink-2">
                        {variantName(slot.variant)} · rank <span className="tabular">{slot.rank}</span> of {slot.of} · intelligence {fmtPct(slot.pct_intelligence)}, value {fmtPct(slot.pct_value)}, speed {fmtPct(slot.pct_speed)} · weight ×{slot.capability.toFixed(2)}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1.5 text-xs text-ink-3">No active release in this tier (counts half the best weighted tier score toward breadth).</p>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <Card className="mt-3" title="Release track record" icon="rocket" hue="orange" subtitle="Competitiveness within the price tier on launch day; momentum follows the change from one release to its successor">
        <ReleaseTimeline points={timeline} color={color} start={start} end={meta.snapshot_date} />
      </Card>

      {impacts.length > 0 && (
        <Card
          className="mt-3"
          title="Latest releases and their impact" icon="bolt" hue="amber"
          subtitle="Each release measured separately, including those launched on the same day"
          action={<MoreLink href={`/releases/?lab=${lab}&period=all`}>All releases of this lab</MoreLink>}
        >
          <ReleaseList rows={impacts} showLab={false} />
        </Card>
      )}

      <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_1fr]">
        <Card title="Health history" icon="trend" hue="green" subtitle="Daily replay of the index and its pillars">
          <HealthChart
            dates={history.dates}
            series={[
              { lab, name: "Health", values: h.health },
              { lab: `${lab}-fl`, name: "Leadership ×100", color: "var(--ink-2)", logo: false, values: h.leadership.map((v) => (v == null ? null : v * 100)) },
              { lab: `${lab}-ls`, name: "Lineup ×100", color: "var(--ink-3)", logo: false, values: h.lineup.map((v) => (v == null ? null : v * 100)) },
            ]}
            initial={[lab]}
            presets={false}
            height={300}
          />
          <InfoNote>Leadership and lineup can be added to show which of the two caused a change.</InfoNote>
        </Card>
        <Card title="Active releases" icon="bulb" hue="violet" subtitle="Best Intelligence Index per release">
          <ColumnChart data={active.slice(0, 10).map((r) => ({ lab, value: r.intelligence, label: r.name, detail: `${r.tier ? TIER_LABEL[r.tier] : "Untiered"} · ${fmtDate(r.date)}` }))} />
        </Card>
      </div>

      {costRows.length > 0 && (
        <Card
          className="mt-3"
          pad={false}
          title="Cost through coding plans" icon="coin" hue="green"
         
          subtitle="Current models at their highest-scoring effort: cost per Intelligence Index task at API prices and through the best coding plan"
          action={<MoreLink href="/cost/">Costs and plans</MoreLink>}
        >
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-rule text-left text-xs text-ink-3">
                  <th className="px-4 py-2 font-normal">Model</th>
                  <th className="px-3 py-2 text-right font-normal">Index</th>
                  <th className="px-3 py-2 text-right font-normal">API $/task</th>
                  <th className="px-3 py-2 font-normal">Best plan</th>
                  <th className="px-4 py-2 text-right font-normal">Plan $/task</th>
                </tr>
              </thead>
              <tbody>
                {costRows.map(({ m, pick }) => (
                  <tr key={m.release} className="border-b border-rule-soft last:border-0">
                    <td className="px-4 py-2 font-medium">{m.name}</td>
                    <td className="tabular px-3 py-2 text-right">{m.intelligence.toFixed(1)}</td>
                    <td className="tabular px-3 py-2 text-right text-ink-2">{usdTask(m.cost_per_task)}</td>
                    <td className="px-3 py-2 text-ink-2">{pick ? <>{pick.plan.product} {pick.plan.plan} · {fmtX(pick.multiplier)}</> : <span className="text-ink-3">none: API only</span>}</td>
                    <td className="tabular px-4 py-2 text-right font-medium">{usdTask(pick ? pick.cost : m.cost_per_task)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
