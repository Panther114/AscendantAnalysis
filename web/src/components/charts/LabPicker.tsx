"use client";

import { useState } from "react";

import { labColor } from "@/lib/palette";
import { LabMark } from "../LabMark";

export interface LabOption {
  lab: string;
  name: string;
  color?: string; // overrides the lab color (e.g. pillar lines on a lab page)
  logo?: boolean;
}

const MAX_CHIPS = 12; // beyond this many the row states the count instead of naming every lab
const BUTTON = "rounded-md border border-rule px-2.5 py-1 text-xs text-ink-2 hover:border-ink-3 hover:text-ink";

function Swatch({ o, on }: { o: LabOption; on: boolean }) {
  return o.logo === false ? (
    <span className="h-2.5 w-2.5 rounded-full" style={{ background: on ? (o.color ?? labColor(o.lab)) : "var(--axis)" }} />
  ) : (
    <LabMark lab={o.lab} name={o.name} size={16} />
  );
}

/**
 * Which labs a chart shows: the selected ones as removable chips, the rest behind a searchable list.
 * Options are in rank order, so "Top 5" means the current leaders. `max` caps the selection
 * (oldest dropped). Short fixed lists (`presets` off) show every option as a toggle instead.
 */
export function LabPicker({
  options,
  selected,
  onChange,
  max,
  presets = true,
  label = "Labs",
}: {
  options: LabOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  max?: number;
  presets?: boolean;
  label?: string;
}) {
  const [query, setQuery] = useState("");
  const toggle = (lab: string) => {
    if (selected.includes(lab)) onChange(selected.filter((l) => l !== lab));
    else onChange(max ? [...selected, lab].slice(-max) : [...selected, lab]);
  };
  const chip = (o: LabOption, on: boolean) => (
    <button
      key={o.lab}
      type="button"
      aria-pressed={on}
      onClick={() => toggle(o.lab)}
      title={on ? `Remove ${o.name}` : `Add ${o.name}`}
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs ${on ? "border-rule bg-sunken text-ink hover:border-ink-3" : "border-rule text-ink-3 hover:text-ink"}`}
    >
      <Swatch o={o} on={on} />
      {o.name}
      {on && <span aria-hidden="true" className="text-ink-3">×</span>}
    </button>
  );

  if (!presets) {
    return (
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label={label}>
        {options.map((o) => chip(o, selected.includes(o.lab)))}
      </div>
    );
  }

  const on = options.filter((o) => selected.includes(o.lab));
  const term = query.trim().toLowerCase();
  const found = options.filter((o) => o.name.toLowerCase().includes(term));
  const top = (n: number) => () => onChange(options.slice(0, max ? Math.min(max, n) : n).map((o) => o.lab));
  return (
    <div className="mb-3 flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <details className="relative">
        <summary className={`${BUTTON} cursor-pointer list-none`}>
          {label}: {on.length === options.length ? `all ${options.length}` : `${on.length} of ${options.length}`} ▾
        </summary>
        <div className="absolute left-0 z-20 mt-1 w-[min(280px,calc(100vw-48px))] rounded-md border border-rule bg-raised p-2 shadow-lg">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search labs"
            aria-label="Search labs"
            className="w-full rounded-md border border-rule bg-surface px-2 py-1.5 text-sm text-ink"
          />
          <div className="my-2 flex flex-wrap gap-1.5">
            <button type="button" className={BUTTON} onClick={top(5)}>Top 5</button>
            {!max && <button type="button" className={BUTTON} onClick={top(10)}>Top 10</button>}
            {!max && <button type="button" className={BUTTON} onClick={top(options.length)}>All</button>}
            <button type="button" className={BUTTON} onClick={() => onChange([])}>None</button>
          </div>
          <div className="max-h-[260px] overflow-y-auto">
            {found.map((o) => (
              <label key={o.lab} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm hover:bg-wash">
                <input type="checkbox" checked={selected.includes(o.lab)} onChange={() => toggle(o.lab)} />
                <Swatch o={o} on />
                <span className="min-w-0 flex-1 truncate">{o.name}</span>
              </label>
            ))}
            {!found.length && <p className="px-1 py-2 text-xs text-ink-3">No matching lab.</p>}
          </div>
          {max && <p className="mt-2 text-xs text-ink-3">Up to {max} labs; adding another removes the oldest.</p>}
        </div>
      </details>
      {on.length <= MAX_CHIPS && on.map((o) => chip(o, true))}
    </div>
  );
}
