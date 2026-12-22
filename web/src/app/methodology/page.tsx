import katex from "katex";
import "katex/dist/katex.min.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";

import { Card, LabLink, PageHeader } from "@/components/ui";
import { BAND_TEXT, cost, labName, meta, perception, sensitivity } from "@/lib/data";
import { fmtDate, fmtHealth } from "@/lib/format";

export const metadata: Metadata = { title: "Methodology" };

function TeX({ children, block = false }: { children: string; block?: boolean }) {
  const html = katex.renderToString(children, { displayMode: block, throwOnError: true, output: "html" });
  return block ? (
    <div className="my-3 overflow-x-auto py-1 text-ink" dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <span dangerouslySetInnerHTML={{ __html: html }} />
  );
}

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="scroll-mt-20 border-t border-rule pt-4" id={title.toLowerCase().replace(/\W+/g, "-")}>
      <h2 className="display mb-3 flex items-baseline gap-3 text-[18px] leading-tight">
        <span className="tabular font-sans text-sm font-normal text-ink-3">{n}</span>
        {title}
      </h2>
      <div className="space-y-3 text-[15px] leading-normal text-ink-2 [&_strong]:font-medium [&_strong]:text-ink">{children}</div>
    </section>
  );
}

export default function MethodologyPage() {
  const c = meta.methodology_config as Record<string, Record<string, unknown>>;
  const L = c.leadership as Record<string, number | number[]>;
  const li = c.lineup as Record<string, number>;
  const fr = c.freshness as Record<string, number>;
  const mo = c.momentum as Record<string, number>;
  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_300px]">
      <article className="min-w-0 space-y-5">
        <PageHeader title="Methodology" note={`Version ${meta.methodology}`}>
          The Health score combines leadership on at least one axis (intelligence, efficiency, value or speed), a competitive lineup
          across price tiers, improvement from release to release, and recent releases. Every input of the ranking comes from
          Artificial Analysis; no sentiment, news or manual scoring is used.
        </PageHeader>

        <Section n={1} title="Data">
          <p>
            Each day a snapshot is taken of the Artificial Analysis models API (intelligence index, prices, speeds, release dates) and the structured
            data embedded in its public leaderboard (cost to run the Intelligence Index, release grouping, open-weights flags). Snapshots are
            gzip-compressed, content-hashed and committed. This build uses snapshot{" "}
            <code className="font-mono text-[13px] text-ink">{meta.snapshot_hash.slice(0, 16)}</code> from {fmtDate(meta.snapshot_date)}.
          </p>
          <p>
            <strong>One index version.</strong> Every score comes from Artificial Analysis Intelligence Index v{meta.index_version}. Artificial
            Analysis rescores models on each major version (moving v4 scores by -16 to +4 points and cost per task by up to 2x), and it has
            rescored only part of its catalogue so far. A model&apos;s own older-version score is never used as if it were current, and a
            snapshot on another version is rejected. Instead, the {meta.counts.bridged_models} models without a v{meta.index_version} score
            carry an <strong>estimated</strong> score (marked * on the charts): a quadratic map from the previous-version score, fitted on
            the {meta.index_bridge.n} models scored on both, scaled by a relative lab offset shrunk towards zero (relative, so it cannot reorder the small estimates of older models). The in-sample error is{" "}
            {meta.index_bridge.rmse} index points (about 3 out of sample, comparable to <TeX>{"\tau"}</TeX> for intelligence), and an estimated
            model has no measured cost per task, so it is imputed. {meta.counts.unscored_models} models never had a score and are left out.
            Estimates are replaced by AA&apos;s own scores as models are rescored.
          </p>
          <p>
            A <strong>release</strong> (such as Claude Opus 5.5) groups its reasoning-effort <strong>variants</strong>. A{" "}
            <strong>product line</strong> is the release name without version numbers (Claude Opus, GPT Sol, Gemini Flash-Lite). On any
            date, the <strong>field</strong> is the newest release in every product line, dropped after{" "}
            {String((c.field as Record<string, number>).shelf_life_days)} days without a successor. A newer release only replaces its
            predecessor if it is at most {String((c.field as Record<string, number>).supersede_gap)} points weaker, so a much weaker side
            release (a ChatGPT, vision or instruct cut) sits next to its flagship instead of hiding it. An unpriced release never
            replaces a priced one: Artificial Analysis often lists a new model days before it prices it, and until then the
            predecessor remains the line&apos;s only release that can hold a tier.
          </p>
          <p>
            Artificial Analysis stops publishing the release grouping of a model once it is retired. The grouping is then restored from the
            last snapshot that contained it; otherwise every reasoning effort of a retired model would count as a release of its own.
          </p>
          <p>
            A lab enters the ranking with its first scored, priced release that qualifies for the field. It stays ranked through periods
            of inactivity. Health falls to zero when all of its releases age out of the competitive field.
          </p>
          <p>
            <strong>Cost</strong> blends what a model costs to actually use with its list price, as a geometric mean:
          </p>
          <TeX block>{String.raw`\log C = \tfrac12 \log(\text{cost per index task}) + \tfrac12 \log(\text{blended \$/1M tokens})`}</TeX>
          <p>
            When cost per task isn&apos;t published, it is estimated from a regression fitted on the {meta.cost_model.n} models that have it.
          </p>
        </Section>

        <Section n={2} title="Tiers">
          <p>
            A release&apos;s tier depends only on its own blended price: <strong>frontier</strong> at ${String((c.tiers as Record<string, number>).frontier_min_price)}
            {" "}per 1M tokens or more, <strong>mid</strong> from ${String((c.tiers as Record<string, number>).mid_min_price)}, <strong>small</strong> below that.
            No other model can move it, so a new, repriced or backdated release elsewhere in the market never changes how an existing model is classed.
            Artificial Analysis drops the price of deprecated models, so a deprecated release with no price takes the blended price of the
            nearest priced release in its product line; models that never had a price stay untiered.
          </p>
        </Section>

        <Section n={3} title="Pillar A: Frontier leadership">
          <p>
            For each axis, the lab&apos;s best position against the <strong>single best rival</strong> is passed through a sigmoid,
            so that 50 means even:
          </p>
          <TeX block>{String.raw`\text{lead} = \sigma\!\left(\frac{\text{margin}}{\tau}\right)`}</TeX>
          <ul className="list-disc space-y-1.5 pl-4">
            <li><strong>Intelligence:</strong> best index score minus the best rival&apos;s, <TeX>{`\\tau = ${L.tau_intelligence}`}</TeX> points.</li>
            <li>
              <strong>Efficiency and value (frontier ownership):</strong> at every capability level <TeX>{"L"}</TeX> from the frontier down,
              compare the cheapest model reaching <TeX>{"L"}</TeX> with the cheapest rival model reaching it:{" "}
              <TeX>{String.raw`\sigma\big(\log(C_\text{rival}/C_\text{lab})/\tau\big)`}</TeX>, with <TeX>{`\\tau = ${L.tau_log_cost}`}</TeX>.
              Efficiency averages levels 0–12 points below the frontier; value averages 13–25. Unreached levels count 0.
            </li>
            <li><strong>Speed</strong> (half weight): fastest model within {String(L.speed_gap)} points of the frontier vs. the fastest rival&apos;s.</li>
          </ul>
          <TeX block>{String.raw`\text{FL} = 0.6\cdot\max(\text{leads}) + 0.4\cdot\text{weighted mean}(\text{leads})`}</TeX>
          <p>Leading on one axis is enough to score well; leading on several is better.</p>
        </Section>

        <Section n={4} title="Pillar B: Lineup">
          <p>
            In each tier, every lab&apos;s best-scoring release is scored against rival labs: 50% intelligence, 40% <strong>value residual</strong>{" "}
            (intelligence above what a field-wide regression on log cost predicts), 10% speed. Each axis is a <strong>soft win rate</strong>, the
            mean over rivals of <TeX>{String.raw`\sigma\big((x - x_\text{rival})/\tau\big)`}</TeX>: it tracks the percentile when the tier is
            crowded, but with only two or three entrants (as in the frontier tier) a narrow gap stays close to even instead of
            counting as a total win or loss. The tier score <TeX>{"s_t"}</TeX> is then weighted by how close the release is to the strongest
            model in the field, so that winning the small tier counts for less than winning the frontier:
          </p>
          <TeX block>{String.raw`c_t = s_t\left(${li.capability_floor} + ${(1 - li.capability_floor).toFixed(1)}\,\frac{I_t}{I_\text{frontier}}\right)`}</TeX>
          <TeX block>{String.raw`\text{LS} = 0.5\cdot\max_t c_t + 0.5\cdot\tfrac13\textstyle\sum_t c_t \quad(\text{missing tier} = 0.5\cdot\max_t c_t)`}</TeX>
          <p>A specialist that wins its tier scores well, and a full lineup earns a breadth bonus. A missing tier counts half the lab&apos;s best weighted tier score rather than 0: tiers are set by price, so a lab that prices every model below the frontier cut-off would otherwise be penalised for low prices rather than for weak models.</p>
        </Section>

        <Section n={5} title="Core, momentum and freshness">
          <TeX block>{String.raw`\text{Core} = 0.55\cdot\max(\text{FL},\text{LS}) + 0.45\cdot\tfrac{\text{FL}+\text{LS}}{2}`}</TeX>
          <p>
            <strong>Momentum.</strong> Every <em>material</em> release is scored in its tier on the day it launched (its at-release competitiveness).
            The trend is the recency-weighted mean change versus its predecessor in the same product line, over the last {mo.window} changes. So
            Grok 4.5 → 4.6 → 4.7 reads as a decline even though each scored higher in absolute terms.
          </p>
          <TeX block>{String.raw`m = \tfrac12\,\sigma(\text{trend}/${mo.tau_trend}) + \tfrac12\,\overline{\text{level}}, \qquad M = ${mo.floor} + ${mo.span}\,m \in [${mo.floor}, ${mo.floor + mo.span}]`}</TeX>
          <p>
            <strong>Freshness.</strong> A release is material if it sets a new lab best in its tier or lands within {fr.material_frontier_gap} points of
            that tier&apos;s leader. After a {fr.grace_days}-day grace period, freshness halves every {fr.half_life_days} days:
          </p>
          <TeX block>{String.raw`\phi = 0.5^{\max(0,\,d-${fr.grace_days})/${fr.half_life_days}}, \qquad F = ${fr.floor} + ${(1 - fr.floor).toFixed(1)}\,\phi`}</TeX>
          <TeX block>{String.raw`\boxed{\text{Health} = 100\cdot\text{Core}\cdot M\cdot F}`}</TeX>
          <p>
            Bands: {BAND_TEXT}. Everything is relative to the field, so a lab that ships
            nothing still moves as rivals ship.
          </p>
        </Section>

        <Section n={6} title="Release impact">
          <p>
            The impact of a release is the change it makes to its lab&apos;s health on launch day. The day is recomputed with and without
            the release, from the current snapshot and with only the models released by then, so the passage of time does not count.
          </p>
          <p>
            <strong>Several releases on one day.</strong> Models launched together overlap: either one alone may restore freshness or win
            the same tier. Each release therefore receives its Shapley value, the average of what it adds over every order in which
            the lab&apos;s releases and the rivals&apos; releases of that day could have arrived:
          </p>
          <TeX block>{String.raw`I_r = \sum_{S \subseteq N \setminus \{r\}} \frac{|S|!\,(|N|-|S|-1)!}{|N|!}\,\big(H(S \cup \{r\}) - H(S)\big)`}</TeX>
          <p>
            The impacts of one day add up exactly to the combined change. The effect of the release on its own, the lab&apos;s rank with and
            without it, and the total change in rivals&apos; health are reported next to it. Health is taken before the cap at 100, which
            would otherwise hide gains of the leading lab. A lab without an earlier ranked release starts from zero, so its first
            ranked release is marked separately.
          </p>
        </Section>

        <Section n={7} title="Determinism">
          <p>
            Scoring is a pure function of (snapshot, configuration): pure-Python arithmetic, stable tie-breaks by id, 6-decimal rounding at stage
            boundaries, and no wall-clock time. CI rebuilds the export three times, twice with shuffled input order, and refuses to deploy unless the
            hashes match. Each day is scored with only the models released by then. Days from the first recorded snapshot onward are scored
            from that day&apos;s own snapshot and kept in an append-only ledger, so a past rank never moves when Artificial Analysis re-measures
            prices, speeds or cost per task; the ledger is restated only when the methodology version or the Intelligence Index major version
            changes. Days before the first recorded snapshot are <em>reconstructed</em> from it.
          </p>
        </Section>

        <Section n={8} title="Robustness">
          <p>
            Each of 13 weights moved ±20% one at a time. The rank range below is what today&apos;s top labs saw across those 26 runs.
          </p>
          <div className="overflow-x-auto rounded-lg border border-rule">
            <table className="w-full min-w-[460px] text-sm">
              <thead>
                <tr className="bg-sunken text-left text-xs text-ink-3">
                  <th className="px-4 py-2 font-normal">Lab</th>
                  <th className="px-2 py-2 text-right font-normal">Rank</th>
                  <th className="px-2 py-2 text-right font-normal">Rank range</th>
                  <th className="px-4 py-2 text-right font-normal">Health range</th>
                </tr>
              </thead>
              <tbody>
                {sensitivity.labs.map((r) => (
                  <tr key={r.lab} className="border-t border-rule">
                    <td className="px-4 py-2"><LabLink lab={r.lab} /></td>
                    <td className="tabular px-2 py-2 text-right">{r.rank}</td>
                    <td className="tabular px-2 py-2 text-right text-ink-2">{r.rank_min === r.rank_max ? "stable" : `${r.rank_min}–${r.rank_max}`}</td>
                    <td className="tabular px-4 py-2 text-right text-ink-2">{fmtHealth(r.health_min)}–{fmtHealth(r.health_max)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section n={9} title="Comparison with perception">
          <p>
            The project owner&apos;s own assessment of the field is recorded as a reference. It is <strong>not</strong> used to tune the weights; this table only
            reports where the data agrees and where it does not.
          </p>
          <div className="overflow-x-auto rounded-lg border border-rule">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="bg-sunken text-left text-xs text-ink-3">
                  <th className="px-4 py-2 font-normal">Lab</th>
                  <th className="px-2 py-2 font-normal">Check</th>
                  <th className="px-2 py-2 font-normal">Expected</th>
                  <th className="px-2 py-2 font-normal">Model says</th>
                  <th className="px-4 py-2 font-normal">Agrees</th>
                </tr>
              </thead>
              <tbody>
                {perception.flatMap((row) =>
                  row.checks.map((ck, i) => (
                    <tr key={`${row.lab}-${ck.check}`} className="border-t border-rule">
                      <td className="px-4 py-2">{i === 0 ? labName(row.lab) : ""}</td>
                      <td className="px-2 py-2 text-ink-2">{ck.check}</td>
                      <td className="px-2 py-2 text-ink-2">{String(ck.expected)}</td>
                      <td className="px-2 py-2">
                        {String(ck.actual)}
                        {ck.detail && <span className="ml-1 text-xs text-ink-3">({ck.detail})</span>}
                      </td>
                      <td className={`px-4 py-2 ${ck.ok ? "text-good" : "text-bad"}`}>{ck.ok ? "Yes" : "No"}</td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
        </Section>

        <Section n={10} title="Cost and coding plans">
          <p>
            The <strong>Costs and plans</strong> chart is separate from the Health Index and does not feed into it. It plots every current
            model variant for which Artificial Analysis publishes a measured <strong>cost per Intelligence Index task</strong> (its cost to run
            the index divided by the number of tasks, at the model&apos;s API list price). Nothing is imputed: a model without a measured cost
            per task is not drawn.
          </p>
          <p>
            A coding plan&apos;s <strong>subsidy</strong> for a model is the API-equivalent value of the plan&apos;s monthly allowance for that
            model divided by the plan&apos;s monthly price:
          </p>
          <TeX block>{String.raw`M_{p,m} = \frac{\text{API-equivalent value of the monthly allowance of } p \text{ for } m}{\text{monthly price of } p}, \qquad \text{cost}_{\text{plan}} = \frac{\text{cost per task}_{\text{API}}}{\max_{p \,\ni\, m}\; M_{p,m}}`}</TeX>
          <p>
            Allowances are converted to dollars the way each plan states them: dollar caps directly (OpenCode Go, GitHub Copilot, Ollama),
            token or credit quotas at the model&apos;s API prices using the provider&apos;s own credit weights (GLM, Qwen, MiniMax), and
            unpublished limits (Claude, ChatGPT, Gemini) from independent metering of real accounts. Where a plan prices tokens below the
            model&apos;s list price, the allowance is re-valued at list price. When a plan has a 5-hour and a weekly window, the monthly
            allowance is the binding one (usually weekly × 30/7). Promotions and off-peak discounts are not counted.
          </p>
          <p>
            Every plan carries <strong>one committed number</strong> per model, used in all calculations. Where independent sources
            disagree, the best-supported estimate is used, the basis states the reason, and the range between the sources is shown. Tiers of one product that the provider scales with
            price (&ldquo;5× the usage at 5× the price&rdquo;) share the same multiplier, so a ratio stated between tiers is always kept
            exactly; tiers get different multipliers only where the provider gives more or less per dollar as the price rises.
          </p>
          <p>
            <strong>New releases.</strong> On plans with a shared dollar or usage allowance, a new model takes over the multiplier of its
            predecessor in the same product line until it is reviewed. Its confidence is lowered by one step (an estimate stays an estimate) and the predecessor is named.
          </p>
          <p>
            Only plans costing <strong>${cost.min_price_usd}/month or more</strong> are eligible: very cheap tiers can carry large nominal
            subsidies but are not usable at scale. Each plan only serves the models in its lineup, so a large subsidy on one lab&apos;s plan
            never reprices a rival&apos;s model. Subsidies are measured for agentic coding traffic, which is cache-heavy; applying them to
            Artificial Analysis&apos;s benchmark token mix assumes the plan&apos;s discount is similar for both. Treat them as estimates with
            the confidence shown per model.
          </p>
          <p>
            Plan data is reviewed by hand and <strong>never updated automatically</strong>: no public source both covers the plans and is
            reliable enough to trust blindly (the best crowd-measured source disagrees with independent measurements by 2–3× on some plans).
            A daily job compares the pinned values with Devforth&apos;s crowd-measured limits, probes every cited source and flags stale
            entries; flagged plans are marked for review on the Costs and plans page. Plan data last reviewed {fmtDate(cost.reviewed)}.
          </p>
        </Section>
      </article>

      <aside className="hidden lg:block">
        <div className="sticky top-20 space-y-2.5">
          <nav aria-label="On this page" className="rounded-lg border border-rule bg-surface p-4 text-sm">
            <p className="mb-2 text-xs text-ink-3">On this page</p>
            <ol className="space-y-1.5">
              {["Data", "Tiers", "Pillar A: Frontier leadership", "Pillar B: Lineup", "Core, momentum and freshness", "Release impact", "Determinism", "Robustness", "Comparison with perception", "Cost and coding plans"].map((t, i) => (
                <li key={t}>
                  <a href={`#${t.toLowerCase().replace(/\W+/g, "-")}`} className="flex gap-2 text-ink-2 hover:text-ink">
                    <span className="tabular w-5 text-xs text-ink-3">{i + 1}</span>
                    {t}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <Card title="Configuration" icon="gear" hue="grey" subtitle="Every constant, as used in this build">
            <pre className="max-h-[45vh] overflow-auto font-mono text-[11px] leading-relaxed text-ink-2">
              {JSON.stringify(meta.methodology_config, null, 1)}
            </pre>
          </Card>
        </div>
      </aside>
    </div>
  );
}
