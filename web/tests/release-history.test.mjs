import assert from "node:assert/strict";
import test from "node:test";

import { raceEvents } from "../src/lib/race.ts";
import { byImpact, byRivalEffect, daysBefore, releaseHistory } from "../src/lib/release-history.ts";

const impact = (points, over = {}) => ({ points, solo: points, siblings: 0, rank: 5, rank_without: 6, rivals: 0, lead_from: null, ...over });
const release = (name, lab, date, imp = null) => ({ name, lab, date, tier: "mid", intelligence: 30, material: true, impact: imp });

test("rival effects sort by magnitude, newest first for ties, with missing values last", () => {
  const rows = releaseHistory({
    missing: release("Missing", "a", "2026-01-05"),
    zero: release("Zero", "a", "2026-01-04", impact(9)),
    gain: release("Gain", "a", "2026-01-03", impact(2, { rivals: 3 })),
    loss: release("Loss", "a", "2026-01-02", impact(4, { rivals: -3 })),
    largest: release("Largest", "a", "2026-01-01", impact(1, { rivals: -8 })),
  }, {}, ["a"], "2026-01-05");
  assert.deepEqual(rows.sort(byRivalEffect).map((r) => r.slug), ["largest", "gain", "loss", "zero", "missing"]);
  assert.deepEqual(rows.sort((a, b) => byRivalEffect(a, b, true)).map((r) => r.slug), ["zero", "gain", "loss", "largest", "missing"]);
  assert.deepEqual(rows.sort((a, b) => byImpact(a, b, true)).map((r) => r.slug), ["largest", "gain", "loss", "zero", "missing"]);
});

test("same-day releases keep their own impact", () => {
  const rows = releaseHistory(
    {
      small: release("Small", "a", "2026-01-02", impact(4, { siblings: 1, solo: 9 })),
      big: release("Big", "a", "2026-01-02", impact(12, { siblings: 1, solo: 17 })),
      debut: release("Debut", "b", "2026-01-01", impact(40, { rank_without: null })),
      old: release("Old", "a", "2024-12-31"),
      future: release("Future", "a", "2026-01-04", impact(1)),
    },
    { a: "Lab A" }, ["a"], "2026-01-03",
  );
  assert.deepEqual(rows.map((r) => r.slug), ["big", "small", "debut", "old"]);
  assert.deepEqual(rows.map((r) => r.impact?.points ?? null), [12, 4, 40, null]);
  assert.deepEqual(rows.map((r) => r.debut), [false, false, true, false]);
  assert.equal(rows[2].hasLabPage, false);
  assert.deepEqual([...rows].sort(byImpact).map((r) => r.slug), ["debut", "big", "small", "old"]);
});

test("race events are per release, and a lead change without a release is kept", () => {
  const dates = Array.from({ length: 20 }, (_, i) => daysBefore("2026-01-20", 19 - i));
  const line = (f) => ({ health: dates.map((_, i) => f(i)) });
  const history = { dates, labs: { a: line((i) => (i >= 1 && i < 15 ? 80 : 40)), b: line(() => 60) } };
  const events = raceEvents(
    history,
    {
      big: release("Big", "a", dates[1], impact(30, { rank: 1, rank_without: 2, lead_from: "b", siblings: 1 })),
      side: release("Side", "a", dates[1], impact(16, { rank: 1, rank_without: 1, siblings: 1 })),
      minor: release("Minor", "a", dates[2], impact(2, { rank: 1, rank_without: 1 })),
    },
    (lab) => lab.toUpperCase(),
  );
  assert.deepEqual(events.map((e) => [e.release, e.kinds, e.dethroned]), [
    ["Big", ["lead", "surge"], "B"],
    ["Side", ["surge"], null],
    [null, ["lead"], "A"],
  ]);
});

test("an unpriced release without a measured effect is marked as awaiting a price", () => {
  const rows = releaseHistory(
    {
      unpriced: { ...release("Unpriced", "a", "2026-01-02", impact(0)), tier: null },
      leads: { ...release("Leads", "a", "2026-01-02", impact(5)), tier: null },
      priced: release("Priced", "a", "2026-01-02", impact(0)),
    },
    { a: "A" },
    ["a"],
    "2026-01-03",
  );
  assert.deepEqual(rows.filter((r) => r.awaitingPrice).map((r) => r.slug), ["unpriced"]);
});
