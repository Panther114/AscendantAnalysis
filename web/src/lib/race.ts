// The race narrative behind the health replay: who led on each day, and the releases that
// reshaped the standings. Derived at build time from history.json + releases.json.
import type { History, ReleaseImpact, ReleaseIndexEntry } from "./types";

export type EventKind = "lead" | "top3" | "surge";

export interface LeaderSpan {
  lab: string;
  name: string;
  start: number; // index into history.dates (inclusive)
  end: number; // inclusive
}

export interface RaceEvent {
  i: number; // index into history.dates
  date: string;
  lab: string;
  labName: string;
  release: string | null; // null when a lead changed hands without a release
  impact: ReleaseImpact | null; // this release alone; null when there is no release
  kinds: EventKind[]; // strongest first
  dethroned: string | null; // previous leader's name, for "lead" events
}

/** A release moves the race when it does at least one of these. */
export const SURGE_POINTS = 15; // it alone adds >= 15 health points...
const SURGE_MAX_RANK = 8; // ...and the lab lands in the top 8 (filters back-of-field noise)
const TOP_N = 3;
const LEAD_ECHO_DAYS = 10; // a lead change this soon after a release that took the lead is the same event

const KIND_WEIGHT: Record<EventKind, number> = { lead: 3, top3: 2, surge: 1 };

/** Strength used to decide which events get a text label when space is tight. */
export function eventWeight(e: RaceEvent): number {
  return Math.max(...e.kinds.map((k) => KIND_WEIGHT[k])) * 1000 + Math.abs(e.impact?.points ?? 0);
}

function dailyLeaders(history: History): (string | null)[] {
  return history.dates.map((_, i) => {
    let best: string | null = null;
    let bestV = -Infinity;
    for (const [lab, s] of Object.entries(history.labs)) {
      const v = s.health[i];
      if (v != null && v > bestV) {
        best = lab;
        bestV = v;
      }
    }
    return best;
  });
}

/** Lab holding the given 0-based place (0 = #1) on each day; null when fewer labs are ranked. */
function dailyPlace(history: History, place: number): (string | null)[] {
  if (place === 0) return dailyLeaders(history);
  return history.dates.map((_, i) => {
    const ranked = Object.entries(history.labs)
      .map(([lab, s]) => ({ lab, v: s.health[i] }))
      .filter((r): r is { lab: string; v: number } => r.v != null)
      .sort((a, b) => b.v - a.v); // stable: ties keep insertion order, like dailyLeaders
    return ranked[place]?.lab ?? null;
  });
}

/** Contiguous runs of days on which one lab held the given 0-based place by health (default #1). */
export function leaderSpans(history: History, nameOf: (lab: string) => string, place = 0): LeaderSpan[] {
  const leaders = dailyPlace(history, place);
  const spans: LeaderSpan[] = [];
  leaders.forEach((lab, i) => {
    if (!lab) return;
    const last = spans[spans.length - 1];
    if (last && last.lab === lab && last.end === i - 1) last.end = i;
    else spans.push({ lab, name: nameOf(lab), start: i, end: i });
  });
  return spans;
}

/** One event per release, so releases a lab ships on the same day are judged separately. */
export function raceEvents(
  history: History,
  releases: Record<string, ReleaseIndexEntry>,
  nameOf: (lab: string) => string,
): RaceEvent[] {
  const index = new Map(history.dates.map((d, i) => [d, i]));
  const events: RaceEvent[] = [];
  for (const r of Object.values(releases)) {
    const i = index.get(r.date);
    const m = r.impact;
    if (i == null || !m) continue;
    const kinds: EventKind[] = [];
    if (m.lead_from) kinds.push("lead");
    if (!m.lead_from && m.rank <= TOP_N && (m.rank_without == null || m.rank_without > TOP_N)) kinds.push("top3");
    if (m.points >= SURGE_POINTS && m.rank <= SURGE_MAX_RANK) kinds.push("surge");
    if (!kinds.length) continue;
    events.push({ i, date: r.date, lab: r.lab, labName: nameOf(r.lab), release: r.name, impact: m, kinds, dethroned: m.lead_from ? nameOf(m.lead_from) : null });
  }

  // Leads that changed hands with no release behind them: the previous leader faded or aged out.
  const leaders = dailyLeaders(history);
  for (let i = 1; i < leaders.length; i++) {
    const lab = leaders[i];
    const prev = leaders[i - 1];
    if (!lab || !prev || lab === prev) continue;
    const caused = Object.values(releases).some((r) => {
      const d = index.get(r.date);
      return r.lab === lab && r.impact?.lead_from != null && d != null && d <= i && i - d <= LEAD_ECHO_DAYS;
    });
    if (caused) continue;
    events.push({ i, date: history.dates[i], lab, labName: nameOf(lab), release: null, impact: null, kinds: ["lead"], dethroned: nameOf(prev) });
  }
  return events.sort((a, b) => a.i - b.i || eventWeight(b) - eventWeight(a));
}
