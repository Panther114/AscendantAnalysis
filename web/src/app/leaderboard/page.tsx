import type { Metadata } from "next";

import { IndexExplorer } from "@/components/charts/IndexExplorer";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import { Card, Delta, InfoNote, LabLink, MoreLink, PageHeader } from "@/components/ui";
import { ViewSwitch } from "@/components/ViewSwitch";
import { BAND_TEXT, leaderboard, meta, unrankedLabs, weekChange } from "@/lib/data";
import { EXPLORER_METRICS, explorerRows } from "@/lib/explorer";
import { fmtDate, fmtHealth } from "@/lib/format";

export const metadata: Metadata = { title: "Lab standings" };

export default function LeaderboardPage() {
  const movers = leaderboard
    .map((s) => ({ s, d: weekChange(s)?.health ?? 0 }))
    .filter((m) => Math.abs(m.d) >= 0.05)
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
    .slice(0, 9);

  return (
    <div>
      <PageHeader title="Lab standings" note={fmtDate(meta.snapshot_date)}>
        Health measures how strong, competitive and current a lab&apos;s model lineup is against its rivals, from 0 to 100.
      </PageHeader>

      <Card
        title={`${leaderboard.length} ranked labs`} icon="trophy" hue="amber"
       
        subtitle={`Health = core (leadership and lineup) × momentum × freshness. Bands: ${BAND_TEXT}.`}
        action={<MoreLink href="/methodology/">Methodology</MoreLink>}
      >
        <ViewSwitch
          views={[
            { key: "table", label: "Table", node: <div className="-mx-4"><LeaderboardTable scores={leaderboard} /></div> },
            { key: "chart", label: "By component", node: <IndexExplorer rows={explorerRows()} metrics={EXPLORER_METRICS} /> },
          ]}
        />
      </Card>

      <Card className="mt-3" title="Largest changes, past 7 days" icon="swap" hue="blue" subtitle="Health a week ago and today" action={<MoreLink href="/trends/">Trends</MoreLink>}>
        <ul className="-my-2 grid gap-x-7 sm:grid-cols-2 lg:grid-cols-3">
          {movers.map(({ s, d }) => (
            <li key={s.lab} className="flex items-center justify-between gap-3 border-b border-rule-soft py-1.5 text-sm">
              <LabLink lab={s.lab} className="flex-1" />
              <span className="tabular whitespace-nowrap text-ink-3">{fmtHealth(s.health - d)} → <span className="text-ink">{fmtHealth(s.health)}</span></span>
              <span className="w-12 text-right"><Delta value={d} /></span>
            </li>
          ))}
        </ul>
        <InfoNote>{unrankedLabs().length} tracked labs are not ranked at present; they are listed in the <MoreLink href="/labs/">lab directory</MoreLink>.</InfoNote>
      </Card>
    </div>
  );
}
