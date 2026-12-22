import { LabLogo } from "@/components/ui";
import { unrankedLabs } from "@/lib/data";
import { fmtDate, scopeReasonText } from "@/lib/format";

/** Labs the index tracks but does not rank today, each with the reason and its latest release. */
export function UnrankedLabs({ compact = false }: { compact?: boolean }) {
  const rows = unrankedLabs();
  return (
    <ul className={`grid gap-3 ${compact ? "sm:grid-cols-2 xl:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"}`}>
      {rows.map(({ lab, meta: m }) => (
        <li key={lab} className="flex h-full flex-col rounded-lg border border-rule bg-surface px-3 py-2">
          <div className="flex items-center gap-3">
            <LabLogo lab={lab} size={20} />
            <p className="min-w-0 flex-1 truncate font-medium">{m.name}</p>
          </div>
          <p className="mt-1 text-xs leading-snug text-ink-2">{scopeReasonText(m.reason)}</p>
          <p className="mt-0.5 text-xs leading-snug text-ink-3">
            {m.latest_release ? (
              <>
                Latest: <span className="text-ink-2">{m.latest_release.name}</span> · {fmtDate(m.latest_release.date)}
              </>
            ) : (
              "No release recorded"
            )}
          </p>
          <p className="mt-0.5 text-xs text-ink-3">
            {m.last_ranked ? `Last ranked ${fmtDate(m.last_ranked)} · peak #${m.peak_rank}` : "Never ranked"}
          </p>
        </li>
      ))}
    </ul>
  );
}
