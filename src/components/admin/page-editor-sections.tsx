"use client";

import { useId } from "react";

import { HeaderStageFields, TermPicker } from "@/components/admin/lazy/builder-fields";
import { fillWords } from "@/lib/admin-fill";
import type { HeaderOverlay } from "@/lib/page-content";
import type { PageLanguage } from "@/lib/page-translation";
import type { Term } from "@/lib/taxonomy";

import { useAdminText } from "./admin-text";
import type { PageOwnerContext } from "./page-context";

/** Sections of the page editor's settings that stand on their own, kept apart so the editor stays under the source-size ratchet. */

const card = "flex flex-col gap-4 rounded-lg border border-line bg-card p-5";
const hint = "text-xs font-normal text-muted";

/** The page's own header (21 November 2026): the site's, or another of the owner's headers. */
export function PageHeaderField({
  headers,
  value,
  onChange,
}: {
  headers: NonNullable<PageOwnerContext["headers"]>;
  value: string | undefined;
  onChange: (header: string | undefined) => void;
}) {
  const ew = useAdminText("builder").editor;
  const id = useId();
  const option = "flex items-center gap-3 text-sm font-medium";
  const radio = "size-4 shrink-0 accent-current";
  return (
    <section aria-labelledby={`${id}-heading`} className={card}>
      <h2 id={`${id}-heading`} className="text-title text-ink">
        {ew.pageHeader}
      </h2>
      <fieldset className="flex flex-col gap-3" aria-describedby={`${id}-hint`}>
        <legend className="sr-only">{ew.pageHeader}</legend>
        {[{ id: undefined, title: ew.pageHeaderSite, published: true }, ...headers.choices].map((choice) => (
          <label key={choice.id ?? ""} className={option}>
            <input type="radio" name={`${id}-header`} checked={value === choice.id} onChange={() => onChange(choice.id)} className={radio} />
            {choice.title}
            {!choice.published && <span className={hint}>{ew.pageHeaderDraft}</span>}
          </label>
        ))}
      </fieldset>
      <p id={`${id}-hint`} className={hint}>
        {ew.pageHeaderHint}
      </p>
    </section>
  );
}

/** The language being written (D55): the main one builds the page; another only says its texts. */
export function LanguageField({
  languages,
  value,
  onChange,
  progress,
}: {
  languages: PageLanguage[];
  value: string;
  onChange: (locale: string) => void;
  progress: (locale: string) => { done: number; of: number };
}) {
  const [main, ...others] = languages;
  const lw = useAdminText("builder").editor.language;
  return (
    <section aria-labelledby="language-heading" className={card}>
      <h2 id="language-heading" className="text-title text-ink">
        {lw.title}
      </h2>
      <div role="radiogroup" aria-labelledby="language-heading" className="flex flex-wrap gap-2">
        {languages.map((language) => {
          const done = language === main ? null : progress(language.locale);
          return (
            <label
              key={language.locale}
              className="relative flex cursor-pointer flex-col rounded-pill border border-edge px-3 py-1.5 text-sm has-checked:border-brand has-checked:bg-inverse has-checked:text-inverse-ink has-focus-visible:outline-2"
            >
              <input
                type="radio"
                name="page-language"
                value={language.locale}
                checked={value === language.locale}
                onChange={() => onChange(language.locale)}
                className="sr-only"
              />
              <span className="font-medium">{language.name}</span>
              <span className="text-xs opacity-80">{done ? fillWords(lw.progress, { done: done.done, of: done.of }) : lw.main}</span>
            </label>
          );
        })}
      </div>
      <p className={hint}>{fillWords(lw.hint, { main: main.name, others: others.map((l) => l.name).join(", ") })}</p>
    </section>
  );
}

/**
 * Where a header lies over the page (D80): nowhere, every page, the front
 * page (a store's) or pages in chosen page categories and tags; only over
 * pages whose first row has a background. How it looks at the top and when it
 * comes back on scroll (D533, `HeaderStageFields`).
 */
export function HeaderOverlayFields({
  value,
  kaizen,
  terms,
  onChange,
  onTerms,
  create,
  manageHref,
}: {
  value: HeaderOverlay | undefined;
  kaizen: boolean;
  terms: Term[];
  onChange: (overlay: HeaderOverlay | undefined) => void;
  onTerms: (terms: Term[]) => void;
  create: PageOwnerContext["actions"]["createTerm"];
  manageHref: string;
}) {
  const id = useId();
  const ow = useAdminText("builder").editor.overlay;
  const where = value?.where ?? "none";
  const choices = [
    { value: "none", label: ow.none },
    { value: "everywhere", label: ow.everywhere },
    ...(kaizen ? [] : [{ value: "front", label: ow.front }]),
    { value: "terms", label: ow.terms },
  ] as const;
  const set = (next: string) =>
    onChange(
      next === "none"
        ? undefined
        : { ...value, where: next as HeaderOverlay["where"], categories: value?.categories ?? [], tags: value?.tags ?? [] },
    );
  return (
    <section aria-labelledby={`${id}-heading`} className="flex flex-col gap-3 rounded-panel border border-line bg-card p-4">
      <h2 id={`${id}-heading`} className="text-title text-ink">
        {ow.title}
      </h2>
      <p className="text-xs text-muted">{ow.intro}</p>
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">{ow.where}</legend>
        {choices.map((choice) => (
          <label key={choice.value} className="flex items-center gap-2 text-sm">
            <input type="radio" name={`${id}-where`} checked={where === choice.value} onChange={() => set(choice.value)} className="size-4" />
            {choice.label}
          </label>
        ))}
      </fieldset>
      {value?.where === "terms" && (
        <TermPicker
          terms={terms}
          value={{ categories: value.categories, tags: value.tags }}
          onChange={(ids) => onChange({ ...value, ...ids })}
          onTerms={onTerms}
          create={create}
          manageHref={manageHref}
        />
      )}
      {/* How it looks at the top of the page and when it comes back on scroll (D533); each starts as the header row has it. */}
      {value && <HeaderStageFields value={value} onChange={onChange} />}
    </section>
  );
}
