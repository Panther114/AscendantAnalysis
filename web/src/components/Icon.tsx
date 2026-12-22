import type { ReactNode } from "react";

import { AXIS_LABEL, TIER_LABEL } from "@/lib/format";
import type { Tier } from "@/lib/types";

/** Icons drawn on a 16 px grid with one stroke width. Decorative: the label next to them carries the meaning. */
const PATHS: Record<string, ReactNode> = {
  home: <path d="M2 7.5 8 2.5l6 5M3.5 6.5v7h9v-7M6.5 13.5v-4h3v4" />,
  trophy: <path d="M4.5 2.5h7v4a3.5 3.5 0 0 1-7 0zM4.5 3.5H2.2c0 2.3 1 3.5 2.6 3.7M11.5 3.5h2.3c0 2.3-1 3.5-2.6 3.7M8 10v2.2M5.3 13.5h5.4" />,
  rocket: <path d="M6 10 4.5 8.5C5.5 5 8 2.5 13.5 2.5c0 5.5-2.5 8-6 9zM5 8.5H2.5L4.5 6M7.5 11v2.5L10 11.5M4 11.2c-1 .6-1.4 1.4-1.5 2.3.9-.1 1.7-.5 2.3-1.5M10.3 5.7h.01" />,
  coin: <path d="M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM9.9 5.8C9.5 5.2 8.8 5 8 5c-1 0-1.9.5-1.9 1.4 0 2.1 3.8 1 3.8 3.1 0 1-.9 1.5-1.9 1.5-.9 0-1.6-.3-2-.9M8 4v8" />,
  book: <path d="M8 4C6.5 2.8 4.5 2.5 2 2.7v9.6c2.5-.2 4.5.1 6 1.2 1.5-1.1 3.5-1.4 6-1.2V2.7C11.5 2.5 9.5 2.8 8 4zM8 4v9.5" />,
  trend: <path d="M2 11.5 6 7.5l2.5 2.5L14 4.5M10.5 4.5H14V8" />,
  down: <path d="M2 4.5 6 8.5 8.5 6 14 11.5M10.5 11.5H14V8" />,
  layers: <path d="M8 2 2 5.2 8 8.4l6-3.2zM2 8.2l6 3.2 6-3.2M2 11l6 3.2L14 11" />,
  map: <><path d="M2.5 2v11.5H14" /><path strokeWidth={2.4} d="M5.5 10.5h.01M7.5 7h.01M10.5 8.5h.01M12.3 3.8h.01" /></>,
  grid: <path d="M2.5 2.5h4.5v4.5H2.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9z" />,
  bolt: <path d="M9 1.8 3.5 9H8l-1 5.2L12.5 7H8z" />,
  clock: <path d="M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM8 4.8V8l2.2 1.5" />,
  shield: <path d="M8 1.8 3 3.6v4c0 3 2 5.3 5 6.6 3-1.3 5-3.6 5-6.6v-4zM5.8 8l1.6 1.6 3-3.2" />,
  target: <path d="M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM8 8h.01" />,
  bars: <path d="M2.5 13.5h11M4 11.5v-4M8 11.5v-9M12 11.5V5.5" />,
  bulb: <path d="M5.8 10.6A4.3 4.3 0 1 1 10.2 10.6v1.2H5.8zM6.4 13.8h3.2M8 11.6V7.8M6.6 6.8 8 7.8l1.4-1" />,
  leaf: <path d="M3 13c0-6 3.5-9.5 10.5-10C13.5 9.5 10.5 12.5 5 11.5M3 13c1.5-3 3.5-5 6-6" />,
  tag: <path d="M2.5 2.5h5.3l5.7 5.7-5.3 5.3-5.7-5.7zM5.3 5.3h.01" />,
  gem: <path d="M4.5 3h7L14 6.3 8 13.5 2 6.3zM2 6.3h12" />,
  cube: <path d="M8 1.8 2.8 4.7v6.2L8 14.2l5.2-3.3V4.7zM2.8 4.7 8 7.8l5.2-3.1M8 7.8v6.4" />,
  feather: <path d="M3 13 9.5 6.5M4.5 11.5V8.2L8.7 4a3.2 3.2 0 0 1 4.3 0c1.2 1.2 1.2 3.1 0 4.3l-4.2 3.2z" />,
  swap: <path d="M2.5 5.5h10M10 3l2.5 2.5L10 8M13.5 10.5h-10M6 8l-2.5 2.5L6 13" />,
  gear: <path d="M2 4.5h6M11.5 4.5H14M2 11.5h2.5M8 11.5h6M9.7 2.8a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4zM6.2 9.8a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4z" />,
  eye: <path d="M1.5 8C3 5 5.3 3.5 8 3.5S13 5 14.5 8C13 11 10.7 12.5 8 12.5S3 11 1.5 8zM8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" />,
};

export type IconName = "home" | "trophy" | "rocket" | "coin" | "book" | "trend" | "down" | "layers" | "map" | "grid" | "bolt" | "clock" | "shield" | "target" | "bars" | "bulb" | "leaf" | "tag" | "gem" | "cube" | "feather" | "swap" | "gear" | "eye";
export type Hue = "violet" | "blue" | "teal" | "green" | "amber" | "orange" | "red" | "grey";

export function Icon({ name, size = 15, hue, className = "" }: { name: IconName; size?: number; hue?: Hue; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      style={hue ? { color: `var(--hue-${hue})` } : undefined}
    >
      {PATHS[name]}
    </svg>
  );
}

export const TIER_STYLE: Record<Tier, { icon: IconName; hue: Hue }> = {
  frontier: { icon: "gem", hue: "violet" },
  mid: { icon: "cube", hue: "blue" },
  small: { icon: "feather", hue: "teal" },
};

/** Price tier with its own icon and color; the same pair is used wherever a tier is named. */
export function TierTag({ tier }: { tier: Tier | null }) {
  if (!tier) return <span className="whitespace-nowrap text-xs text-ink-3">No price tier</span>;
  const { icon, hue } = TIER_STYLE[tier];
  return (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-px align-middle text-xs leading-4 text-ink"
      style={{ background: `color-mix(in srgb, var(--hue-${hue}) 13%, transparent)` }}
    >
      <Icon name={icon} size={12} hue={hue} />
      {TIER_LABEL[tier]}
    </span>
  );
}

export const AXIS_STYLE: Record<keyof typeof AXIS_LABEL, { icon: IconName; hue: Hue }> = {
  intelligence: { icon: "bulb", hue: "violet" },
  efficiency: { icon: "leaf", hue: "green" },
  value: { icon: "tag", hue: "amber" },
  speed: { icon: "bolt", hue: "orange" },
};

const CONFIDENCE_HUE: Record<string, Hue> = { official: "green", measured: "teal", derived: "blue", estimate: "amber" };

/** Colored dot for how well a plan multiplier is supported; always followed by the word. */
export function ConfidenceDot({ confidence }: { confidence: string | null }) {
  return <span aria-hidden="true" className="mr-1 inline-block h-2 w-2 rounded-full align-baseline" style={{ background: `var(--hue-${CONFIDENCE_HUE[confidence ?? ""] ?? "grey"})` }} />;
}
