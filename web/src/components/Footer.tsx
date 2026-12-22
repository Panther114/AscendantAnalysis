import { meta } from "@/lib/data";
import { fmtDate } from "@/lib/format";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function Footer() {
  return (
    <footer className="border-t border-rule">
      <div className="mx-auto flex w-full max-w-[1320px] flex-wrap items-baseline justify-between gap-x-8 gap-y-2 px-4 py-3 text-[13px] text-ink-3 sm:px-6">
        <p className="tabular">
          Data: <a className="text-ink-2 hover:text-ink" href="https://artificialanalysis.ai">Artificial Analysis</a>, snapshot of {fmtDate(meta.snapshot_date)}{" "}
          (<span className="font-mono text-xs">{meta.snapshot_hash.slice(0, 12)}</span>). Methodology v{meta.methodology}.
        </p>
        <p className="flex gap-3">
          <a className="hover:text-ink" href={`${BASE}/data/leaderboard.json`}>Rankings (JSON)</a>
          <a className="hover:text-ink" href={`${BASE}/data/releases.json`}>Releases (JSON)</a>
          <a className="hover:text-ink" href={`${BASE}/data/cost.json`}>Costs (JSON)</a>
        </p>
      </div>
    </footer>
  );
}
