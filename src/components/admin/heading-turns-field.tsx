"use client";

import { HEADING_TURN_MAX, HEADING_TURNS_MAX, type HeadingBlock } from "@/lib/page-content";
import { TURN_SECONDS } from "@/lib/heading-turns";

import { useAdminText } from "./admin-text";
import { Check, NumberField } from "./block-fields";
import { TextInput } from "./ui/field";

/**
 * Words that take turns with a dual heading's second part (D963): behind a switch, a word a line (up to `HEADING_TURNS_MAX`), and how long
 * each shows. Switched off, the words go.
 */
export function HeadingTurnsField({ block, onChange }: { block: HeadingBlock; onChange: (block: HeadingBlock) => void }) {
  const hw = useAdminText("builder").heading;
  const turns = block.turns ?? [];
  const set = (next: string[] | undefined) => onChange({ ...block, turns: next, ...(next ? {} : { turnSeconds: undefined }) });
  return (
    <div className="flex flex-col gap-2">
      <Check label={hw.turns} hint={hw.turnsHint} checked={block.turns !== undefined} onChange={(on) => set(on ? [""] : undefined)} />
      {block.turns !== undefined && (
        <>
          <ol className="flex flex-col gap-2">
            {turns.map((word, index) => (
              <li key={index} className="flex items-center gap-2">
                <TextInput
                  aria-label={`${hw.turnWord} ${index + 2}`}
                  value={word}
                  maxLength={HEADING_TURN_MAX}
                  onChange={(event) => set(turns.map((one, i) => (i === index ? event.target.value : one)))}
                  className="min-w-0 flex-1"
                />
                <button type="button" aria-label={`${hw.removeTurn} ${index + 2}`} title={hw.removeTurn} onClick={() => set(turns.filter((_, i) => i !== index))} className="inline-flex size-10 items-center justify-center rounded-md text-muted hover:bg-sunken">
                  <span aria-hidden>×</span>
                </button>
              </li>
            ))}
          </ol>
          {turns.length < HEADING_TURNS_MAX && (
            <button type="button" onClick={() => set([...turns, ""])} className="inline-flex min-h-10 w-fit items-center rounded-pill border border-edge px-4 text-sm font-medium hover:bg-sunken">
              {hw.addTurn}
            </button>
          )}
          <NumberField
            label={hw.turnSeconds}
            value={block.turnSeconds ?? TURN_SECONDS}
            min={1}
            max={8}
            unit={hw.seconds}
            onChange={(seconds) => onChange({ ...block, turnSeconds: seconds === TURN_SECONDS ? undefined : seconds })}
          />
        </>
      )}
    </div>
  );
}
