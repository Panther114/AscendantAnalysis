import Link from "next/link";
import type { ReactNode } from "react";

import { labs } from "@/lib/data";
import { fmtSigned } from "@/lib/format";
import { bandLevel } from "@/lib/palette";
import { type Hue, Icon, type IconName } from "./Icon";
import { LabMark } from "./LabMark";

export function Card({
  title,
  subtitle,
  icon,
  hue = "blue",
  action,
  children,
  className = "",
  pad = true,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  icon?: IconName;
  hue?: Hue;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  pad?: boolean;
}) {
  return (
    <section className={`min-w-0 rounded-md border border-rule bg-surface ${className}`}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 px-4 pt-2.5">
          <div className="min-w-0">
            {title && (
              <h2 className="display flex items-center gap-1.5 text-[16px] leading-snug">
                {icon && <Icon name={icon} size={16} hue={hue} />}
                {title}
              </h2>
            )}
            {subtitle && <p className="text-[13px] leading-snug text-ink-3">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={pad ? "px-4 pb-3 pt-2.5" : ""}>{children}</div>
    </section>
  );
}

/** Page title, what the page shows, and the date of the data behind it. */
export function PageHeader({ title, note, children }: { title: ReactNode; note?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-3 pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="display text-[22px] leading-tight sm:text-[25px]">{title}</h1>
        {note && <p className="tabular text-[13px] text-ink-3">{note}</p>}
      </div>
      {children && <div className="mt-0.5 max-w-[1200px] text-[14px] leading-snug text-ink-2">{children}</div>}
    </header>
  );
}

/** Lab logo tile (server-side convenience wrapper around LabMark). */
export function LabLogo({ lab, size = 20 }: { lab: string; size?: number }) {
  return <LabMark lab={lab} name={labs[lab]?.name} size={size} />;
}

export function LabLink({ lab, className = "", size = 20 }: { lab: string; className?: string; size?: number }) {
  return (
    <Link href={`/labs/${lab}/`} className={`group/lab inline-flex min-w-0 items-center gap-2.5 ${className}`} title={labs[lab]?.name ?? lab}>
      <LabLogo lab={lab} size={size} />
      <span className="truncate group-hover/lab:underline group-hover/lab:underline-offset-4">{labs[lab]?.name ?? lab}</span>
    </Link>
  );
}

const BAND_HUE: Hue[] = ["grey", "orange", "amber", "blue", "green"]; // Peripheral ... Ascendant

/** Band badge: an ascending 5-step glyph (filled steps = band) + label. Not color-dependent. */
export function BandBadge({ band, size = "sm" }: { band: string; size?: "sm" | "md" }) {
  const lvl = bandLevel(band);
  const h = size === "md" ? 14 : 11;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-ink-2 ${size === "md" ? "text-sm" : "text-xs"}`}>
      <svg width={h + 4} height={h} viewBox="0 0 18 14" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x={i * 3.6} y={14 - (i + 1) * 2.8} width={2.6} height={(i + 1) * 2.8} rx={0.6} fill={i < lvl ? `var(--hue-${BAND_HUE[lvl - 1]})` : "var(--band-off)"} />
        ))}
      </svg>
      {band}
    </span>
  );
}

export function Delta({ value, digits = 1, suffix = "" }: { value: number | null | undefined; digits?: number; suffix?: string }) {
  if (value == null) return <span className="text-ink-3">new</span>;
  const rounded = Number(value.toFixed(digits));
  if (rounded === 0) return <span className="tabular text-ink-3">–</span>;
  const up = rounded > 0;
  return (
    <span className={`tabular inline-flex items-center gap-0.5 ${up ? "text-good" : "text-bad"}`}>
      <span aria-hidden="true">{up ? "▲" : "▼"}</span>
      <span className="sr-only">{up ? "up" : "down"}</span>
      {fmtSigned(Math.abs(rounded), digits).replace("+", "")}
      {suffix}
    </span>
  );
}

export function Meter({ value, max = 1, color = "var(--ink)", height = 6, label }: { value: number; max?: number; color?: string; height?: number; label?: string }) {
  const pct = Math.max(0, Math.min(1, value / max)) * 100;
  return (
    <div role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label} className="relative w-full overflow-hidden rounded-full bg-sunken" style={{ height }}>
      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

export function Sparkline({ values, width = 96, height = 22, color = "var(--ink)" }: { values: (number | null)[]; width?: number; height?: number; color?: string }) {
  const pts = values.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] != null);
  if (pts.length < 2) return <svg width={width} height={height} aria-hidden="true" />;
  const n = values.length - 1;
  const x = (i: number) => +(2 + (i / n) * (width - 6)).toFixed(2);
  const y = (v: number) => +(height - 3 - (v / 100) * (height - 6)).toFixed(2);
  const d = pts.map(([i, v], k) => `${k ? "L" : "M"}${x(i)},${y(v)}`).join("");
  const area = `${d}L${x(pts[pts.length - 1][0])},${height}L${x(pts[0][0])},${height}Z`;
  const [li, lv] = pts[pts.length - 1];
  return (
    <svg width={width} height={height} aria-hidden="true" className="overflow-visible">
      <path d={area} fill={color} opacity={0.08} />
      <path d={d} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(li)} cy={y(lv)} r={2.5} fill={color} stroke="var(--surface)" strokeWidth={1.5} />
    </svg>
  );
}

export function InfoNote({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-xs leading-snug text-ink-3">{children}</p>;
}

export function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-[13px] text-ink-2 underline decoration-rule underline-offset-4 hover:text-ink hover:decoration-ink">
      {children}
    </Link>
  );
}
