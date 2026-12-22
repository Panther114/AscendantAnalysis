"use client";

/** Segmented control. */
export function Tabs({ options, value, onChange, className = "mb-3" }: { options: { key: string; label: string }[]; value: string; onChange: (key: string) => void; className?: string }) {
  return (
    <div className={`${className} flex min-w-0 max-w-full overflow-x-auto [scrollbar-width:none]`}>
      <div className="inline-flex shrink-0 rounded-md bg-sunken p-0.5 text-[13px]" role="tablist">
        {options.map((o) => {
          const on = value === o.key;
          return (
            <button
              key={o.key}
              role="tab"
              type="button"
              aria-selected={on}
              onClick={() => onChange(o.key)}
              className={`whitespace-nowrap rounded-[5px] px-2.5 py-0.5 ${on ? "bg-raised text-ink shadow-[0_0_0_1px_var(--rule)]" : "text-ink-2 hover:text-ink"}`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
