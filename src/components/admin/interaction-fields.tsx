"use client";

import { useState, type ReactNode } from "react";

import { countWords, fillWords } from "@/lib/admin-fill";
import { SHADOWS, type Shadow } from "@/lib/grid-view";
import {
  CLICK_INTENTS,
  INTENT_NEEDS_PART,
  clickIntent,
  clickTargets,
  clicksOn,
  setClick,
  setGroup,
  setHidden,
  setLook,
  setRevealDo,
  setStartOn,
  type ClickIntent,
  type ClickTarget,
} from "@/lib/interaction-edit";
import { POSE_KEYS, POSE_LIMITS, type PartMotion, type StateLook } from "@/lib/motion";
import { blockText, pageParts, type PageRow } from "@/lib/page-content";
import { partsIn } from "@/lib/page-rows";

import { useAdminText } from "./admin-text";
import { Check } from "./check-field";
import { ColorField } from "./colour-field";
import { Fold, Folds } from "./settings-panel-parts";
import { Field, Select as KitSelect, TextInput } from "./ui/field";

/**
 * A part's interactions (D966), in its Motion tab: for Homer, "When clicked" and, where it acts on another part, which (the part a click
 * shows is hidden until then); for Lisa, one fold with its looks while pointed at and while switched on, whether it starts on, its group,
 * and whether it is hidden until a click shows it. Loaded with the settings fields (`lazy/builder-fields.tsx`), not with the builder.
 */
export function InteractionFields({
  self,
  motion,
  rows,
  onChange,
  onPart,
}: {
  /** The part's id. */
  self: string;
  motion: PartMotion | undefined;
  rows: PageRow[];
  onChange: (motion: PartMotion | undefined) => void;
  /** Changes another part's motion: the part a click shows is hidden until clicked. */
  onPart: (id: string, edit: (motion: PartMotion | undefined) => PartMotion | undefined) => void;
}) {
  const w = useAdminText("blocks").interactions;
  const names = useAdminText("builder").blockNames as Record<string, string>;
  const click = motion?.click;
  const stored = clickIntent(click);
  // An intent that needs a part waits here, saving nothing, until one is chosen.
  const [pending, setPending] = useState<ClickIntent | null>(null);
  const intent = pending ?? stored;
  const targets = clickTargets(rows, self);
  const to = click?.to;
  const target = to ? targets.find((t) => t.id === to) : undefined;
  const all = pageParts(rows);
  const hiddenTarget = Boolean(target?.part.motion?.states?.hidden);

  /** A part this one showed goes back to being shown when nothing else on the page shows it. */
  const release = (id: string | undefined) => {
    if (!id || clicksOn(rows, id).some((part) => part.id !== self)) return;
    onPart(id, (m) => setHidden(m, false));
  };

  const choose = (next: ClickIntent) => {
    const keep = next === "reveal" || next === "scroll" || next === "replay" ? to : undefined;
    if (stored === "reveal" && next !== "reveal") release(to);
    setPending(INTENT_NEEDS_PART.includes(next) && !keep ? next : null);
    onChange(setClick(motion, next, keep));
    if (next === "reveal" && keep) onPart(keep, (m) => setHidden(m, true));
  };

  const pick = (id: string) => {
    setPending(null);
    if (intent === "reveal" && id !== to) release(to);
    onChange(setClick(motion, intent, id || undefined));
    if (intent === "reveal" && id) onPart(id, (m) => setHidden(m, true));
  };

  const short = (text: string) => (text.length > 28 ? `${text.slice(0, 27)}…` : text);
  /** A row or column named with the first words it holds, so the part is found by what it says. */
  const saying = (t: ClickTarget) => {
    const text = partsIn(t.part).flatMap((p) => ("type" in p && p.type !== "row" ? [blockText(p).trim()] : [])).find(Boolean);
    return text ? ` · ${short(text)}` : "";
  };
  const label = (t: ClickTarget) => {
    if (t.kind === "row") return fillWords(w.row, { row: t.row }) + saying(t);
    if (t.kind === "column") return fillWords(w.column, { column: t.column ?? 1 }) + saying(t);
    const block = t.part as Parameters<typeof blockText>[0];
    const text = blockText(block).trim();
    const name = names[block.type] ?? block.type;
    return fillWords(w.block, { name: text ? `${name}: ${short(text)}` : name, column: t.column ?? 1 });
  };
  const byRow = new Map<number, ClickTarget[]>();
  for (const t of targets) byRow.set(t.row, [...(byRow.get(t.row) ?? []), t]);

  const own = all.find((part) => part.id === self);
  const shownBy = clicksOn(rows, self).filter((part) => part.motion?.click?.do !== "scroll" && part.motion?.click?.do !== "replay").length;
  const states = motion?.states;
  const summary =
    [states?.hover && w.summary.hover, states?.on && w.summary.on, states?.hidden && w.summary.hidden].filter(Boolean).join(" · ") || w.summary.none;

  return (
    <>
      <section aria-label={w.title} className="flex flex-col gap-3 border-t border-line pt-4" data-interactions="">
        <div className="flex flex-col gap-0.5">
          <h3 className="text-body-strong text-ink">{w.title}</h3>
          <p className="text-xs text-muted">{w.hint}</p>
        </div>
        <Select label={w.does} value={intent} onChange={(value) => choose(value as ClickIntent)}>
          {CLICK_INTENTS.map((key) => (
            <option key={key} value={key}>
              {w.intents[key]}
            </option>
          ))}
        </Select>
        {(INTENT_NEEDS_PART.includes(intent) || intent === "replay") && (
          <Select label={w.which} value={to ?? ""} onChange={pick}>
            <option value="">{intent === "replay" ? w.thisPart : w.choose}</option>
            {[...byRow].map(([row, list]) => (
              <optgroup key={row} label={fillWords(w.row, { row })}>
                {list.map((t) => (
                  <option key={t.id} value={t.id}>
                    {label(t)}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        )}
        {to && !target && <p className="text-xs text-danger-text">{w.gone}</p>}
        {intent === "reveal" && target && (
          <>
            <Check
              label={w.hiddenUntil}
              hint={w.hiddenUntilHint}
              checked={hiddenTarget}
              onChange={(hidden) => onPart(target.id, (m) => setHidden(m, hidden))}
            />
            <Select label={w.each} value={click?.do ?? "toggle"} onChange={(value) => onChange(setRevealDo(motion, value as "toggle" | "show" | "hide"))}>
              {(["toggle", "show", "hide"] as const).map((key) => (
                <option key={key} value={key}>
                  {w.eachOptions[key]}
                </option>
              ))}
            </Select>
          </>
        )}
        {intent === "look" && <p className="text-xs text-muted">{w.lookNote}</p>}
        {intent === "replay" && !(target?.part ?? own)?.motion?.enter && <p className="text-xs text-muted">{w.replayNote}</p>}
      </section>
      <Folds>
        <Fold id="states" title={w.fold} summary={summary} defaultOpen={intent === "look"}>
          <LookFields
            title={w.hover}
            hint={w.hoverHint}
            look={states?.hover}
            onPatch={(patch) => onChange(setLook(motion, "hover", patch))}
          />
          <LookFields title={w.on} hint={w.onHint} look={states?.on} onPatch={(patch) => onChange(setLook(motion, "on", patch))} />
          <Check label={w.startOn} checked={Boolean(states?.startOn)} onChange={(on) => onChange(setStartOn(motion, on))} />
          <TextField label={w.group} hint={w.groupHint} value={states?.group ?? ""} onChange={(group) => onChange(setGroup(motion, group))} />
          <div className="flex flex-col gap-1">
            <Check label={w.hidden} hint={w.hiddenHint} checked={Boolean(states?.hidden)} onChange={(hidden) => onChange(setHidden(motion, hidden))} />
            {states?.hidden && (
              <p className={`pl-7 text-xs ${shownBy === 0 ? "text-danger-text" : "text-muted"}`}>
                {shownBy === 0 ? w.nobodyShows : countWords(shownBy, w.shownBy)}
              </p>
            )}
          </div>
        </Fold>
      </Folds>
    </>
  );
}

/** One look: its colours, a shadow, and how it moves, grows, turns, fades or blurs. */
function LookFields({
  title,
  hint,
  look,
  onPatch,
}: {
  title: string;
  hint: string;
  look: StateLook | undefined;
  onPatch: (patch: Partial<StateLook>) => void;
}) {
  const w = useAdminText("blocks").interactions;
  const shadows = useAdminText("builder").frameFields.shadows as Record<Shadow, string>;
  return (
    <fieldset className="flex flex-col gap-3 rounded-md border border-line p-3" data-look={title}>
      <legend className="px-1 text-sm font-medium">{title}</legend>
      <p className="text-xs text-muted">{hint}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {(["background", "color", "border"] as const).map((key) => (
          <ColorField
            key={key}
            label={w[key]}
            value={look?.[key]}
            onChange={(colour) => onPatch({ [key]: colour })}
            onClear={() => onPatch({ [key]: undefined })}
          />
        ))}
      </div>
      <Select label={w.shadow} value={look?.shadow ?? ""} onChange={(value) => onPatch({ shadow: (value || undefined) as Shadow | undefined })}>
        <option value="">{w.noShadow}</option>
        {(Object.keys(SHADOWS) as Shadow[]).map((key) => (
          <option key={key} value={key}>
            {shadows[key]}
          </option>
        ))}
      </Select>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {POSE_KEYS.map((key) => (
          <NumberInput
            key={key}
            label={w.moves[key]}
            unit={key === "scale" || key === "opacity" ? "%" : key === "rotate" ? "°" : "px"}
            min={POSE_LIMITS[key].min}
            max={POSE_LIMITS[key].max}
            placeholder={POSE_LIMITS[key].neutral}
            value={look?.[key]}
            onChange={(value) => onPatch({ [key]: value === POSE_LIMITS[key].neutral ? undefined : value })}
          />
        ))}
      </div>
    </fieldset>
  );
}

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return (
    <Field label={label}>
      {(control) => (
        <KitSelect full value={value} onChange={(event) => onChange(event.target.value)} {...control}>
          {children}
        </KitSelect>
      )}
    </Field>
  );
}

function NumberInput({
  label,
  unit,
  min,
  max,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  unit: string;
  min: number;
  max: number;
  placeholder: number;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
}) {
  return (
    <Field label={label}>
      {(control) => (
        <div className="flex items-center gap-1">
          <TextInput
            full
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            placeholder={String(placeholder)}
            value={value ?? ""}
            onChange={(event) => {
              const text = event.target.value;
              if (text === "") return onChange(undefined);
              const n = Math.round(Number(text));
              if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
            }}
            className="min-w-0 tabular-nums"
            {...control}
          />
          <span aria-hidden className="text-xs text-muted">
            {unit}
          </span>
        </div>
      )}
    </Field>
  );
}

function TextField({ label, hint, value, onChange }: { label: string; hint: string; value: string; onChange: (value: string) => void }) {
  return (
    <Field label={label} hint={hint}>
      {(control) => <TextInput full value={value} maxLength={40} onChange={(event) => onChange(event.target.value)} {...control} />}
    </Field>
  );
}
