"use client";

import { fillWords } from "@/lib/admin-fill";
import { SPACE_STEPS, stepOf } from "@/lib/space-scale";
import { useAdminText } from "./admin-text";

/**
 * The spacing scale's steps (D984), XS to XXL, as buttons: one press sets a space to the step, and the one it is now is pressed (none
 * when it is a number typed by hand). The numbers stay below them for a side of its own.
 */
export function SpaceSteps({ kind, value, onPick }: { kind: "inside" | "outside" | "gap"; value: number | null; onPick: (px: number) => void }) {
  const sw = useAdminText("builderPanel").spaceScale;
  const now = value === null ? null : stepOf(value);
  const steps = [{ key: 0 as const, label: sw.none, px: 0 }, ...SPACE_STEPS];
  return (
    <div role="group" aria-label={sw[kind]} className="flex flex-wrap items-center gap-1">
      {kind !== "gap" && <span className="mr-1 text-xs text-muted">{sw[kind]}</span>}
      {steps.map((step) => (
        <button
          key={step.key}
          type="button"
          aria-pressed={now === step.key}
          title={fillWords(sw.pixels, { n: step.px })}
          onClick={() => onPick(step.px)}
          className="min-h-8 rounded-md border border-line px-2 text-xs hover:bg-sunken aria-pressed:border-brand aria-pressed:bg-sunken aria-pressed:font-medium aria-pressed:text-ink"
        >
          {step.label}
        </button>
      ))}
    </div>
  );
}
