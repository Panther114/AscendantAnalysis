// Server-only data access. JSON is statically imported, so every page is pre-rendered at
// build time from the pipeline export and no data is fetched at runtime.
import costJson from "@data/cost.json";
import fieldJson from "@data/field.json";
import historyJson from "@data/history.json";
import labsJson from "@data/labs.json";
import leaderboardJson from "@data/leaderboard.json";
import metaJson from "@data/meta.json";
import ownershipJson from "@data/ownership.json";
import perceptionJson from "@data/perception.json";
import releasesJson from "@data/releases.json";
import sensitivityJson from "@data/sensitivity.json";

import type {
  CostData,
  FieldOut,
  History,
  LabMeta,
  LabScore,
  Meta,
  OwnershipLevel,
  PerceptionRow,
  ReleaseIndexEntry,
  Sensitivity,
} from "./types";

export const meta = metaJson as unknown as Meta;
export const labs = labsJson as unknown as Record<string, LabMeta>;
export const leaderboard = leaderboardJson as unknown as LabScore[];
export const history = historyJson as unknown as History;
export const field = fieldJson as unknown as FieldOut;
export const ownership = ownershipJson as unknown as {
  frontier: number;
  levels: OwnershipLevel[];
};
export const perception = perceptionJson as unknown as PerceptionRow[];
export const releases = releasesJson as unknown as Record<string, ReleaseIndexEntry>;
export const sensitivity = sensitivityJson as unknown as Sensitivity;
export const cost = costJson as unknown as CostData;

export function labName(slug: string | null | undefined): string {
  if (!slug) return "—";
  return labs[slug]?.name ?? slug;
}

export function releaseName(slug: string): string {
  return releases[slug]?.name ?? field.releases.find((r) => r.slug === slug)?.name ?? slug;
}

const variantNames = new Map(field.releases.flatMap((r) => r.variants.map((v) => [v.slug, v.name] as const)));

export function variantName(slug: string | null | undefined): string {
  if (!slug) return "—";
  return variantNames.get(slug) ?? slug;
}

export function scoreFor(lab: string): LabScore | undefined {
  return leaderboard.find((s) => s.lab === lab);
}

/** Every ranked lab, in current rank order (the order pickers and "Top N" presets use). */
export function rankedLabs(): string[] {
  return leaderboard.map((s) => s.lab);
}


/** Labs with no rank today, most recently ranked first, then by latest release. */
export function unrankedLabs(): { lab: string; meta: LabMeta }[] {
  return Object.entries(labs)
    .filter(([, m]) => !m.ranked)
    .map(([lab, meta]) => ({ lab, meta }))
    .sort(
      (a, b) =>
        (b.meta.last_ranked ?? "").localeCompare(a.meta.last_ranked ?? "") ||
        (b.meta.latest_release?.date ?? "").localeCompare(a.meta.latest_release?.date ?? "") ||
        a.meta.name.localeCompare(b.meta.name),
    );
}

export function labNames(): Record<string, string> {
  return Object.fromEntries(Object.entries(labs).map(([k, v]) => [k, v.name]));
}

/** Change in a lab's health and rank over the last 7 days; null when it was not ranked then. */
export function weekChange(s: LabScore): { health: number; rank: number } | null {
  const then = new Date(Date.parse(`${meta.snapshot_date}T00:00:00Z`) - 7 * 864e5).toISOString().slice(0, 10);
  const i = history.dates.indexOf(then);
  const h = history.labs[s.lab]?.health[i];
  const r = history.labs[s.lab]?.rank[i];
  return h == null || r == null ? null : { health: s.health - h, rank: r - s.rank };
}

/** Band cut-offs from the methodology config, e.g. "Ascendant from 75, ..., Peripheral below". */
export const BAND_TEXT = (meta.methodology_config.bands as unknown as [number, string][])
  .map(([min, name]) => (min > 0 ? `${name} from ${min}` : `${name} below`))
  .join(", ");
