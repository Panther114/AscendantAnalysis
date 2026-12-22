import type { ReleaseImpact, ReleaseIndexEntry, Tier } from "./types";

export interface ReleaseRecord {
  slug: string;
  name: string;
  lab: string;
  labName: string;
  hasLabPage: boolean;
  date: string;
  tier: Tier | null;
  intelligence: number;
  material: boolean;
  impact: ReleaseImpact | null;
  /** The lab was not ranked without this release, so its impact is counted from zero. */
  debut: boolean;
  /** No published price and no measured effect: the model cannot enter a tier, so 0 would mislead. */
  awaitingPrice: boolean;
}

/** One record per release, newest first, each with its own launch-day impact. */
export function releaseHistory(
  releases: Record<string, ReleaseIndexEntry>,
  names: Record<string, string>,
  rankedLabs: string[],
  snapshotDate: string,
): ReleaseRecord[] {
  const ranked = new Set(rankedLabs);
  return Object.entries(releases)
    .filter(([, r]) => r.date <= snapshotDate)
    .map(([slug, r]) => ({
      slug,
      name: r.name,
      lab: r.lab,
      labName: names[r.lab] ?? r.lab,
      hasLabPage: ranked.has(r.lab),
      date: r.date,
      tier: r.tier,
      intelligence: r.intelligence,
      material: r.material,
      impact: r.impact,
      debut: r.impact != null && r.impact.rank_without == null,
      awaitingPrice: r.tier == null && r.impact != null && Math.abs(r.impact.points) < 0.05,
    }))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.impact?.points ?? 0) - (a.impact?.points ?? 0) || a.name.localeCompare(b.name) || a.slug.localeCompare(b.slug));
}

/** Missing measurements stay last in either direction. */
function compareMeasured(a: number | undefined, b: number | undefined, ascending: boolean): number {
  if (a == null || b == null) return Number(a == null) - Number(b == null);
  return ascending ? a - b : b - a;
}

export function byImpact(a: ReleaseRecord, b: ReleaseRecord, ascending = false): number {
  return compareMeasured(a.impact?.points, b.impact?.points, ascending) || b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug);
}

/** Compare magnitudes, retaining newest-first order for ties. */
export function byRivalEffect(a: ReleaseRecord, b: ReleaseRecord, ascending = false): number {
  return compareMeasured(
    a.impact ? Math.abs(a.impact.rivals) : undefined,
    b.impact ? Math.abs(b.impact.rivals) : undefined,
    ascending,
  );
}

/** ISO date `days` before `date`. */
export function daysBefore(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - days * 864e5).toISOString().slice(0, 10);
}
