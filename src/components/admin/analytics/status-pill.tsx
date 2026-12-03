import type { ReactNode } from "react";

export type PillTone = "good" | "warning" | "bad" | "neutral" | "info";

const PILL_ICON: Record<PillTone, string> = { good: "✓", warning: "!", bad: "✕", neutral: "•", info: "i" };
const PILL_CLASS: Record<PillTone, string> = {
  good: "border-(--chart-good) text-(--chart-good)",
  warning: "border-(--chart-warn) text-(--chart-warn)",
  bad: "border-(--chart-bad) text-(--chart-bad)",
  neutral: "border-line text-muted",
  info: "border-line text-ink",
};

/** A short state in words ("Out of stock", "Behind pace") with an icon, so colour is never all it says. */
export function StatusPill({ tone = "neutral", children }: { tone?: PillTone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${PILL_CLASS[tone]}`}>
      <span aria-hidden="true" className="text-[0.85em] leading-none">
        {PILL_ICON[tone]}
      </span>
      <span>{children}</span>
    </span>
  );
}
