import { history, weekChange } from "@/lib/data";
import { AXIS_LABEL, fmtHealth, fmtMult } from "@/lib/format";
import { labColor } from "@/lib/palette";
import type { LabScore } from "@/lib/types";
import { AXIS_STYLE, Icon } from "./Icon";
import { BandBadge, Delta, LabLink, Sparkline } from "./ui";

function strongest(s: LabScore) {
  const scored = s.leads.filter((l) => l.score != null);
  if (!scored.length) return null;
  return scored.reduce((a, b) => ((b.score ?? 0) > (a.score ?? 0) ? b : a));
}

function Pillar({ value, color }: { value: number; color: string }) {
  const v = Math.round(value * 100);
  return (
    <div className="flex items-center gap-2">
      <span className="tabular w-6 text-right text-ink">{v}</span>
      <span className="relative h-1 w-14 overflow-hidden rounded-full bg-sunken">
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${v}%`, background: color }} />
      </span>
    </div>
  );
}

function Row({ s }: { s: LabScore }) {
  const top = strongest(s);
  const spark = history.labs[s.lab]?.health.slice(-92) ?? [];
  const week = weekChange(s);
  return (
    <tr className="group border-t border-rule-soft transition-colors hover:bg-wash">
      <td className="py-1 pl-4 pr-1">
        <span className="tabular text-ink-2">{s.rank}</span>
      </td>
      <td className="w-9 px-1 text-[11px]"><Delta value={week?.rank} digits={0} /></td>
      <td className="max-w-[230px] px-2 py-1 font-medium">
        <LabLink lab={s.lab} size={18} />
      </td>
      <td className="w-[240px] px-2 py-1">
        <div className="flex items-center gap-3">
          <span className="display tabular w-11 text-right text-[15px] leading-none">{fmtHealth(s.health)}</span>
          <span className="relative h-2 flex-1 overflow-hidden rounded-sm bg-sunken">
            <span className="absolute inset-y-0 left-0" style={{ width: `${s.health}%`, background: labColor(s.lab) }} />
          </span>
        </div>
      </td>
      <td className="px-2 py-1 text-xs">
        <Delta value={week?.health} />
      </td>
      <td className="hidden px-2 py-1 md:table-cell">
        <BandBadge band={s.band} />
      </td>
      <td className="hidden px-2 py-1 text-xs lg:table-cell"><Pillar value={s.leadership} color="var(--hue-violet)" /></td>
      <td className="hidden px-2 py-1 text-xs lg:table-cell"><Pillar value={s.lineup} color="var(--hue-teal)" /></td>
      <td className="tabular hidden px-2 py-1 text-xs text-ink-2 lg:table-cell">{fmtMult(s.momentum)}</td>
      <td className="tabular hidden px-2 py-1 text-xs text-ink-2 lg:table-cell">{fmtMult(s.freshness_multiplier)}</td>
      <td className="hidden px-2 py-1 text-xs xl:table-cell">
        {top && (
          <span className={`inline-flex items-center gap-1.5 whitespace-nowrap ${(top.score ?? 0) >= 0.5 ? "text-ink" : "text-ink-3"}`}>
            <Icon name={AXIS_STYLE[top.axis].icon} size={13} hue={AXIS_STYLE[top.axis].hue} />
            {AXIS_LABEL[top.axis]}{(top.score ?? 0) >= 0.5 && " (leads)"}
          </span>
        )}
      </td>
      <td className="hidden py-0.5 pl-2 pr-4 sm:table-cell">
        <Sparkline values={spark} color={labColor(s.lab)} />
      </td>
    </tr>
  );
}

const TH = "px-2 py-1 text-left text-xs font-normal text-ink-3";

export function LeaderboardTable({ scores, collapseAfter = 15 }: { scores: LabScore[]; collapseAfter?: number }) {
  const head = (
    <thead className="border-b border-rule">
      <tr>
        <th className={`${TH} pl-4`}>#</th>
        <th className={TH}><span className="sr-only">Rank change</span></th>
        <th className={TH}>Lab</th>
        <th className={TH}>Health</th>
        <th className={TH}>7 days</th>
        <th className={`${TH} hidden md:table-cell`}>Band</th>
        <th className={`${TH} hidden lg:table-cell`}>Leadership</th>
        <th className={`${TH} hidden lg:table-cell`}>Lineup</th>
        <th className={`${TH} hidden lg:table-cell`}>Momentum</th>
        <th className={`${TH} hidden lg:table-cell`}>Freshness</th>
        <th className={`${TH} hidden xl:table-cell`}>Strongest at</th>
        <th className={`${TH} hidden pr-4 sm:table-cell`}>13 weeks</th>
      </tr>
    </thead>
  );
  const top = scores.slice(0, collapseAfter);
  const rest = scores.slice(collapseAfter);
  return (
    // `relative` makes this the containing block for sr-only (absolute) labels, so they're
    // clipped by the scroller instead of widening the page on phones.
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[560px] border-collapse text-sm">
        {head}
        <tbody>
          {top.map((s) => (
            <Row key={s.lab} s={s} />
          ))}
        </tbody>
      </table>
      {rest.length > 0 && (
        <details className="group/more border-t border-rule">
          <summary className="flex cursor-pointer list-none items-center justify-center gap-2 py-3 text-[13px] text-ink-2 hover:text-ink">
            <span className="group-open/more:hidden">Show all {scores.length} labs</span>
            <span className="hidden group-open/more:inline">Show fewer</span>
          </summary>
          <table className="w-full min-w-[560px] border-collapse text-sm">
            <tbody>
              {rest.map((s) => (
                <Row key={s.lab} s={s} />
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}
