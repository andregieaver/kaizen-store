"use client";

import { useId } from "react";

import { useAdminText } from "@/components/admin/admin-text";
import { Select, TextInput } from "@/components/admin/ui/field";
import type { ExtensionChoice } from "@/lib/extension-offer";
import type { ExtensionsBlock } from "@/lib/page-content";
import type { BlockPatch } from "@/lib/page-rows";

import { Check } from "./check-field";

/**
 * The Extensions block in the page builder (D748 E8): its settings (currency, which price shows or a switch, whole amounts, the one to
 * recommend, the comparison table, which extensions and bundles show, the button, as the Plans block has)
 * (its stand-in on the canvas, which reads no catalogue, is in `extensions-block-stand-in.tsx`). The extensions, bundles and prices are edited under Plans → Extensions; a change
 * there shows on the page. Each extension and bundle is on unless switched off here (`hide`), so one added to the catalogue later shows too.
 */

export function ExtensionsFields({
  block,
  currencies,
  choices,
  labelMax,
  onChange,
}: {
  block: ExtensionsBlock;
  currencies: readonly string[];
  /** The catalogue's extensions and bundles, each one a switch (`hide`). */
  choices: readonly ExtensionChoice[];
  /** The longest button text (`BUTTON_LABEL_MAX`, handed in: the content rules are not this script's). */
  labelMax: number;
  onChange: (patch: BlockPatch<ExtensionsBlock>) => void;
}) {
  const id = useId();
  const w = useAdminText("builder").extensions;
  const hide = block.hide ?? [];
  const show = (choice: ExtensionChoice, on: boolean) => {
    const next = on ? hide.filter((hidden) => hidden !== choice.id) : [...hide.filter((hidden) => hidden !== choice.id), choice.id];
    onChange({ hide: next.length > 0 ? next : undefined });
  };
  const extensions = choices.filter((choice) => choice.kind === "extension");
  const bundles = choices.filter((choice) => choice.kind === "bundle");
  // What can be recommended: what the block shows (a bundle only while the bundles show).
  const recommendable = choices.filter((choice) => !hide.includes(choice.id) && (choice.kind === "extension" || block.bundles !== false));
  const pw = useAdminText("builder").plans;
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted">{w.hint}</p>
      <label htmlFor={`${id}-currency`} className="flex flex-col gap-1 text-sm font-medium">
        {w.currency}
        <Select
          id={`${id}-currency`}
          value={block.currency && currencies.includes(block.currency) ? block.currency : ""}
          onChange={(event) => onChange({ currency: event.target.value || undefined })}
        >
          <option value="">{w.currencyMost}</option>
          {currencies.map((currency) => (
            <option key={currency} value={currency}>
              {currency}
            </option>
          ))}
        </Select>
      </label>
      <label htmlFor={`${id}-interval`} className="flex flex-col gap-1 text-sm font-medium">
        {pw.prices}
        <Select
          id={`${id}-interval`}
          value={block.switcher ? "switch" : (block.interval ?? "")}
          onChange={(event) => {
            // A switch keeps a yearly choice as where it starts; the others show one interval, or both (as the Plans block, D481).
            const kind = event.target.value;
            onChange(kind === "switch" ? { switcher: true, interval: block.interval === "year" ? "year" : undefined } : { switcher: undefined, interval: (kind || undefined) as ExtensionsBlock["interval"] });
          }}
        >
          <option value="">{pw.monthlyYearly}</option>
          <option value="month">{pw.monthly}</option>
          <option value="year">{pw.yearly}</option>
          <option value="switch">{pw.switcher}</option>
        </Select>
      </label>
      {block.switcher && (
        // Which side of the switch a visitor sees first: monthly unless yearly is chosen (plain radios: the builder's `Choices` reaches zod).
        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1 font-medium">{pw.shownFirst}</legend>
          {(["month", "year"] as const).map((start) => (
            <label key={start} className="flex items-center gap-2">
              <input
                type="radio"
                name={`${id}-first`}
                checked={(block.interval === "year" ? "year" : "month") === start}
                onChange={() => onChange({ interval: start === "year" ? "year" : undefined })}
                className="size-4"
              />
              {start === "year" ? pw.firstYearly : pw.firstMonthly}
            </label>
          ))}
        </fieldset>
      )}
      <Check label={w.wholeAmounts} hint={w.wholeAmountsHint} checked={block.decimals === "hide_whole"} onChange={(whole) => onChange({ decimals: whole ? "hide_whole" : undefined })} />
      <label htmlFor={`${id}-highlight`} className="flex flex-col gap-1 text-sm font-medium">
        {w.recommend}
        <Select
          id={`${id}-highlight`}
          value={recommendable.some((choice) => choice.id === block.highlightId) ? block.highlightId : ""}
          onChange={(event) => onChange({ highlightId: event.target.value || undefined })}
        >
          <option value="">{pw.noneChoice}</option>
          {recommendable.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {choice.name}
            </option>
          ))}
        </Select>
      </label>
      <Check label={pw.comparison} hint={w.comparisonHint} checked={block.comparison === true} onChange={(comparison) => onChange({ comparison: comparison ? true : undefined })} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{w.show}</legend>
        <p className="text-xs text-muted">{w.showHint}</p>
        {extensions.length === 0 && <p className="text-sm text-muted">{w.noChoices}</p>}
        {extensions.map((choice) => (
          <Check key={choice.id} label={choice.name} checked={!hide.includes(choice.id)} onChange={(on) => show(choice, on)} />
        ))}
      </fieldset>
      <Check label={w.bundles} hint={w.bundlesHint} checked={block.bundles !== false} onChange={(shown) => onChange({ bundles: shown ? undefined : false })} />
      {block.bundles !== false && bundles.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{w.showBundles}</legend>
          {bundles.map((choice) => (
            <Check key={choice.id} label={choice.name} checked={!hide.includes(choice.id)} onChange={(on) => show(choice, on)} />
          ))}
        </fieldset>
      )}
      <label htmlFor={`${id}-label`} className="flex flex-col gap-1 text-sm font-medium">
        {w.buttonText}
        <TextInput
          id={`${id}-label`}
          value={block.buttonLabel}
          maxLength={labelMax}
          placeholder={w.buttonPlaceholder}
          onChange={(event) => onChange({ buttonLabel: event.target.value })}
        />
      </label>
      <label htmlFor={`${id}-href`} className="flex flex-col gap-1 text-sm font-medium">
        {w.buttonAddress}
        <TextInput id={`${id}-href`} value={block.buttonHref} placeholder={"/sign-up"} onChange={(event) => onChange({ buttonHref: event.target.value })} />
        <span className="text-xs font-normal text-muted">{w.buttonAddressHint}</span>
      </label>
    </div>
  );
}
