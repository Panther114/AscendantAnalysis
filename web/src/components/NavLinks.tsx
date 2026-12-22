"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { type Hue, Icon, type IconName } from "./Icon";

interface Item {
  href: string;
  label: string;
  icon: IconName;
  hue: Hue;
}

interface Section extends Item {
  /** Path prefixes (no trailing slash) that belong to this section. "/" matches only the home page. */
  match: string[];
  sub?: Item[];
}

// Site hierarchy: how labs rank, what was released, what models cost, and how it is computed.
// Sections with sub-pages get a second row of tabs.
export const SECTIONS: Section[] = [
  { href: "/", label: "Overview", icon: "home", hue: "blue", match: ["/"] },
  {
    href: "/leaderboard/",
    label: "Lab rankings",
    icon: "trophy",
    hue: "amber",
    match: ["/leaderboard", "/trends", "/tiers", "/frontier", "/labs"],
    sub: [
      { href: "/leaderboard/", label: "Standings", icon: "bars", hue: "amber" },
      { href: "/trends/", label: "Trends", icon: "trend", hue: "green" },
      { href: "/tiers/", label: "Price tiers", icon: "layers", hue: "violet" },
      { href: "/frontier/", label: "Capability map", icon: "map", hue: "blue" },
      { href: "/labs/", label: "Lab directory", icon: "grid", hue: "teal" },
    ],
  },
  { href: "/releases/", label: "Releases", icon: "rocket", hue: "orange", match: ["/releases"] },
  {
    href: "/cost/",
    label: "Costs and plans",
    icon: "coin",
    hue: "green",
    match: ["/cost"],
    sub: [
      { href: "/cost/#chart", label: "Intelligence vs. cost", icon: "map", hue: "blue" },
      { href: "/cost/#best", label: "Best plan per model", icon: "target", hue: "green" },
      { href: "/cost/#plans", label: "Coding plans", icon: "tag", hue: "amber" },
      { href: "/cost/#audit", label: "Sources and audit", icon: "shield", hue: "teal" },
    ],
  },
  { href: "/methodology/", label: "Methodology", icon: "book", hue: "violet", match: ["/methodology"] },
];

const strip = (p: string) => (p.length > 1 ? p.replace(/\/$/, "") : p);

export function sectionOf(path: string): Section | undefined {
  const p = strip(path);
  return SECTIONS.find((s) => s.match.some((m) => (m === "/" ? p === "/" : p === m || p.startsWith(`${m}/`))));
}

export function NavLinks() {
  const current = sectionOf(usePathname());
  return (
    <nav aria-label="Sections" className="flex max-w-full items-center gap-1 overflow-x-auto text-sm [scrollbar-width:none]">
      {SECTIONS.map((s) => {
        const on = current?.href === s.href;
        return (
          <Link
            key={s.href}
            href={s.href}
            aria-current={on ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 sm:px-2.5 ${on ? "bg-sunken font-medium text-ink" : "text-ink-2 hover:text-ink"}`}
          >
            <Icon name={s.icon} hue={s.hue} className={on ? "" : "hidden sm:block"} />
            {s.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Second row: the pages (or page sections) inside the current section. */
export function SubNav() {
  const path = usePathname();
  const current = sectionOf(path);
  if (!current?.sub) return null;
  const p = strip(path);
  return (
    <div className="border-t border-rule-soft">
      <nav aria-label={current.label} className="mx-auto flex h-8 w-full max-w-[1320px] items-center gap-1 overflow-x-auto px-4 text-[13px] [scrollbar-width:none] sm:px-6">
        {current.sub.map((i) => {
          const hrefPath = strip(i.href.split("#")[0]);
          const on = !i.href.includes("#") && p === hrefPath;
          return (
            <Link
              key={i.href}
              href={i.href}
              aria-current={on ? "page" : undefined}
              className={`relative inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1 ${on ? "font-medium text-ink" : "text-ink-2 hover:text-ink"}`}
            >
              <Icon name={i.icon} size={13} hue={i.hue} />
              {i.label}
              {on && <span aria-hidden="true" className="absolute inset-x-2.5 -bottom-[2px] h-[2px] bg-ink" />}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
