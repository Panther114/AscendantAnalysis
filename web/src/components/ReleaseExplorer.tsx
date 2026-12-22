"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

import { fmtDate, fmtSigned } from "@/lib/format";
import { labColor } from "@/lib/palette";
import { byImpact, byRivalEffect, daysBefore, type ReleaseRecord } from "@/lib/release-history";
import { Tabs } from "./charts/Tabs";
import { TierTag } from "./Icon";
import { LabMark } from "./LabMark";

const PAGE_SIZE = 20;
const controlClass = "w-full rounded-md border border-rule bg-surface px-2.5 py-1 text-sm text-ink";

const PERIODS: [string, string][] = [["30", "Past 30 days"], ["90", "Past 90 days"], ["365", "Past year"], ["all", "All releases"]];
const DEFAULT_PERIOD = "90";
const SORTS = [
  { key: "impact", label: "Impact" },
  { key: "rivals", label: "Rivals" },
  { key: "index", label: "Index" },
  { key: "date", label: "Date" },
];

function Pagination({ page, pages, setPage }: { page: number; pages: number; setPage: (page: number) => void }) {
  if (pages <= 1) return null;
  const button = "rounded-md border border-rule px-3 py-1 text-ink-2 enabled:hover:border-ink-3 enabled:hover:text-ink disabled:opacity-40";
  return (
    <nav aria-label="Release pages" className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
      <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} className={button}>Previous</button>
      <span className="tabular text-xs text-ink-3">Page {page + 1} of {pages}</span>
      <button type="button" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className={button}>Next</button>
    </nav>
  );
}

function LabName({ record }: { record: ReleaseRecord }) {
  return record.hasLabPage
    ? <Link href={`/labs/${record.lab}/`} className="hover:text-ink hover:underline hover:underline-offset-4">{record.labName}</Link>
    : <>{record.labName}</>;
}

/** Rank without the release, then with it. */
function RankChange({ r }: { r: ReleaseRecord }) {
  if (!r.impact) return <span className="text-ink-3">—</span>;
  const { rank, rank_without: before } = r.impact;
  if (before === rank) return <span className="text-ink-3">{rank}</span>;
  return <>{before ?? "unranked"} → <span className="font-medium text-ink">{rank}</span></>;
}

export function ReleaseExplorer({ records, today }: { records: ReleaseRecord[]; today: string }) {
  const params = useSearchParams();
  const [pageState, setPage] = useState(0);
  const labs = useMemo(() => [...new Map(records.map((r) => [r.lab, r.labName])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [records]);
  const years = useMemo(() => [...new Set(records.map((r) => r.date.slice(0, 4)))].sort().reverse(), [records]);
  const query = params.get("q") ?? "";
  const labParam = params.get("lab") ?? "";
  const tierParam = params.get("tier") ?? "";
  const periodParam = params.get("period") ?? params.get("year") ?? "";
  const lab = labs.some(([slug]) => slug === labParam) ? labParam : "";
  const tier = ["frontier", "mid", "small", "untiered"].includes(tierParam) ? tierParam : "";
  const period = years.includes(periodParam) || PERIODS.some(([k]) => k === periodParam) ? periodParam : DEFAULT_PERIOD;
  const sort = SORTS.find(({ key }) => key === params.get("sort"))?.key ?? "impact";
  const ascending = params.get("order") === "asc";
  const orderLabel = ascending ? "Sort descending" : "Sort ascending";
  const debuts = params.get("debuts") !== "hide";

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    const inPeriod = (d: string) => (period === "all" ? true : years.includes(period) ? d.startsWith(period) : d > daysBefore(today, Number(period)));
    const out = records.filter((r) =>
      (!term || `${r.name} ${r.labName} ${r.slug}`.toLowerCase().includes(term)) &&
      (!lab || r.lab === lab) && inPeriod(r.date) && (!tier || (r.tier ?? "untiered") === tier) && (debuts || !r.debut),
    );
    if (sort === "date") return ascending ? out.sort((a, b) => a.date.localeCompare(b.date)) : out;
    if (sort === "index") return out.sort((a, b) => ascending ? a.intelligence - b.intelligence : b.intelligence - a.intelligence);
    const compare = sort === "rivals" ? byRivalEffect : byImpact;
    return out.sort((a, b) => compare(a, b, ascending));
  }, [records, years, today, query, lab, tier, period, sort, ascending, debuts]);
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.impact?.points ?? 0)));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(pageState, pages - 1);

  function update(key: string, value: string, replace = false) {
    const url = new URL(window.location.href);
    url.searchParams.delete("year");
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    window.history[replace ? "replaceState" : "pushState"](null, "", url);
    setPage(0);
  }

  const th = "px-3 py-2 font-normal";
  return (
    <section aria-label="Releases" className="rounded-lg border border-rule bg-surface">
      <div className="grid grid-cols-2 gap-3 px-4 pt-3 lg:grid-cols-[2fr_1.2fr_1fr_1fr]">
        <input type="search" value={query} onChange={(e) => update("q", e.target.value, true)} placeholder="Search release or lab" aria-label="Search release or lab" className={controlClass} />
        <select value={lab} onChange={(e) => update("lab", e.target.value)} aria-label="Lab" className={controlClass}>
          <option value="">All labs</option>
          {labs.map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}
        </select>
        <select value={period} onChange={(e) => update("period", e.target.value === DEFAULT_PERIOD ? "" : e.target.value)} aria-label="Period" className={controlClass}>
          {PERIODS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <select value={tier} onChange={(e) => update("tier", e.target.value)} aria-label="Price tier" className={controlClass}>
          <option value="">All tiers</option>
          <option value="frontier">Frontier</option>
          <option value="mid">Mid</option>
          <option value="small">Small</option>
          <option value="untiered">No published price</option>
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-[13px] text-ink-2">
        <div className="flex max-w-full items-center gap-1.5">
          <Tabs options={SORTS} value={sort} onChange={(k) => update("sort", k === "impact" ? "" : k)} className="[&_button]:px-1.5 sm:[&_button]:px-2" />
          <button type="button" title={orderLabel} aria-label={orderLabel} onClick={() => update("order", ascending ? "" : "asc")}
            className="grid size-7 shrink-0 place-items-center rounded-md border border-rule text-base leading-none hover:border-ink-3 hover:text-ink">
            {ascending ? "↑" : "↓"}
          </button>
        </div>
        <label className="flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={debuts} onChange={(e) => update("debuts", e.target.checked ? "" : "hide")} className="accent-current" />
          Include debuts
        </label>
        <span aria-live="polite" className="tabular ml-auto text-xs text-ink-3">{rows.length} of {records.length} releases</span>
      </div>
      {rows.length ? (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-sm">
            <thead>
              <tr className="border-y border-rule text-left text-xs text-ink-3">
                <th className="py-2 pl-4 pr-3 font-normal">Release</th>
                <th className={th}>Impact, points</th>
                <th className={th}>Tier</th>
                <th className={th}>Date</th>
                <th className={`${th} text-right`}>Index</th>
                <th className={`${th} text-right`}>If released alone</th>
                <th className={th}>Lab rank</th>
                <th className="py-2 pl-3 pr-4 text-right font-normal">Effect on rivals</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((r) => (
                <tr key={r.slug} className="border-b border-rule-soft align-middle hover:bg-wash">
                  <td className="py-1 pl-4 pr-3">
                    <div className="flex items-center gap-2.5">
                      <LabMark lab={r.lab} name={r.labName} size={20} />
                      <div className="min-w-[132px] sm:flex sm:items-baseline sm:gap-2">
                        <p className="font-medium leading-snug sm:whitespace-nowrap">{r.name}</p>
                        <p className="text-xs text-ink-3 sm:whitespace-nowrap">
                          <LabName record={r} />
                          {r.debut && <> · first ranked release</>}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-1">
                    {r.awaitingPrice ? (
                      <span className="text-ink-3">No published price yet</span>
                    ) : r.impact ? (
                      <span className="flex items-center gap-2.5">
                        <span className={`tabular w-11 text-right font-medium ${r.impact.points < 0 ? "text-bad" : "text-good"}`}>{fmtSigned(r.impact.points)}</span>
                        <span aria-hidden="true" className="h-2 w-12 bg-sunken sm:w-28">
                          <span className="block h-full" style={{ width: `${(Math.abs(r.impact.points) / max) * 100}%`, background: labColor(r.lab) }} />
                        </span>
                      </span>
                    ) : (
                      <span className="text-ink-3">Not available</span>
                    )}
                  </td>
                  <td className="px-3 py-1"><TierTag tier={r.tier} /></td>
                  <td className="tabular whitespace-nowrap px-3 py-1 text-ink-2">{fmtDate(r.date)}</td>
                  <td className="tabular px-3 py-1 text-right">{r.intelligence.toFixed(1)}</td>
                  <td className="tabular px-3 py-1 text-right text-ink-2">{r.impact && r.impact.siblings > 0 ? fmtSigned(r.impact.solo) : <span className="text-ink-3">—</span>}</td>
                  <td className="tabular whitespace-nowrap px-3 py-1 text-ink-2"><RankChange r={r} /></td>
                  <td className="tabular py-1 pl-3 pr-4 text-right text-ink-2">{r.impact ? fmtSigned(r.impact.rivals) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="border-t border-rule px-4 py-6 text-sm text-ink-2">No releases match these filters.</p>
      )}
      <Pagination page={page} pages={pages} setPage={setPage} />
    </section>
  );
}
