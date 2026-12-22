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

/** Largest impact first; releases without a measured impact last. */
export function byImpact(a: ReleaseRecord, b: ReleaseRecord): number {
  return (b.impact?.points ?? -Infinity) - (a.impact?.points ?? -Infinity) || b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug);
}

/** Largest change in rival health first, in either direction. Ties retain newest-first order. */
export function byRivalEffect(a: ReleaseRecord, b: ReleaseRecord): number {
  return (b.impact ? Math.abs(b.impact.rivals) : -1) - (a.impact ? Math.abs(a.impact.rivals) : -1);
}

/** ISO date `days` before `date`. */
export function daysBefore(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - days * 864e5).toISOString().slice(0, 10);
}
