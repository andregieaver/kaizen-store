"use client";

import { useAdminText } from "./admin-text";

/**
 * Measure (D977): rulers, sizes and distances over the canvas while it is on (Shift + R). The switch alone, in the builder's first
 * scripts and drawn with the page, so the canvas's switches never move once it is up; what it shows is `builder-precision.tsx`, loaded
 * when the canvas is first pointed at or Measure is pressed. A ruler without a word, as the switches beside it fill their line; its name is for screen readers and the
 * pointer's tip.
 */
export function MeasureToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const w = useAdminText("builder").precision;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={w.measure}
      onClick={() => onChange(!on)}
      aria-keyshortcuts="Shift+R"
      title={`${w.measureTitle} ${w.keys}`}
      className="flex size-9 items-center justify-center rounded-pill border border-edge aria-pressed:border-brand aria-pressed:bg-sunken"
    >
      <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth={1.5}>
        <rect x="1.5" y="4.5" width="13" height="7" rx="1" />
        <path d="M4.5 4.5v3M7.5 4.5v2M10.5 4.5v3" />
      </svg>
    </button>
  );
}
