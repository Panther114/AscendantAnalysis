import { fmtDate, fmtSigned } from "@/lib/format";
import { labColor } from "@/lib/palette";
import type { ReleaseRecord } from "@/lib/release-history";
import { TierTag } from "./Icon";
import { LabLogo } from "./ui";

/** Compact list of releases with the impact each one had by itself on its lab's health. */
export function ReleaseList({ rows, showLab = true }: { rows: ReleaseRecord[]; showLab?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.impact?.points ?? 0)));
  return (
    <ul className="-my-1">
      {rows.map((r) => (
        <li key={r.slug} className="flex items-center gap-2.5 border-b border-rule-soft py-1 text-sm last:border-0">
          {showLab && <LabLogo lab={r.lab} size={18} />}
          <div className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-2">
            <p className="truncate font-medium sm:shrink-0">{r.name}</p>
            <p className="tabular truncate text-xs text-ink-3">
              {showLab && `${r.labName}, `}{fmtDate(r.date)}
              {r.debut ? ", first ranked release" : r.impact && r.impact.rank_without !== r.impact.rank ? `, rank ${r.impact.rank_without} → ${r.impact.rank}` : ""}
            </p>
          </div>
          {r.tier && <span className="hidden leading-none xl:inline"><TierTag tier={r.tier} /></span>}
          <span aria-hidden="true" className="hidden h-2 w-20 bg-sunken sm:block">
            {r.impact && <span className="block h-full" style={{ width: `${(Math.abs(r.impact.points) / max) * 100}%`, background: labColor(r.lab) }} />}
          </span>
          <span className="tabular w-14 whitespace-nowrap text-right font-medium">{r.awaitingPrice ? <span className="text-xs font-normal text-ink-3">No price</span> : r.impact ? <span className={r.impact.points < 0 ? "text-bad" : "text-good"}>{fmtSigned(r.impact.points)}</span> : <span className="font-normal text-ink-3">—</span>}</span>
        </li>
      ))}
    </ul>
  );
}
