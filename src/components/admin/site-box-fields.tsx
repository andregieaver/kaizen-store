"use client";

import { useEffect, useMemo, useState } from "react";

import { fillWords } from "@/lib/admin-fill";
import type { AdminLang } from "@/lib/admin-lang";
import type { SiteBoxMessages } from "@/lib/admin-messages/site-box.en";
import type { Term } from "@/lib/taxonomy";
import {
  BOX_KINDS,
  BOX_RULES_MAX,
  BOX_WIDTH,
  type BoxChoice,
  type BoxKind,
  type BoxRule,
  type SiteBox,
} from "@/lib/part-css";

import { useAdminLang } from "./admin-text";
import { Check } from "./check-field";
import { ColorField } from "./colour-field";
import type { PageOwnerContext } from "./page-context";
import { PhoneRow } from "./phone-row";
import { PixelRange } from "./pixel-range";
import { Button } from "./ui/button";
import { Select, TextInput } from "./ui/field";

type Words = SiteBoxMessages;
type LoadWords = PageOwnerContext["panelWords"];

/**
 * The boxed site's settings (D1051): the Theme tab's (the whole site, and Lisa's exceptions by kind of page, category and tag) and a
 * page's own (as the site, boxed or full width). Their words (`site-box.{en,nb}.ts`) are asked of the editor's words action once per
 * language and page load, when they first show: no editor carries them otherwise.
 */
const asked = new Map<AdminLang, Promise<Words | null>>();
const came = new Map<AdminLang, Words>();

/** The words; null while they are on their way or where there are none to read. */
export function useBoxWords(load: LoadWords | undefined): Words | null {
  const lang = useAdminLang();
  const [got, setGot] = useState<{
    lang: AdminLang;
    words: Words | null;
  } | null>(null);
  useEffect(() => {
    if (!load || came.has(lang)) return;
    let live = true;
    let ask = asked.get(lang);
    if (!ask) {
      ask = load("box").then(
        (answer) => answer?.siteBox ?? null,
        () => null,
      );
      asked.set(lang, ask);
      void ask.then((words) => {
        if (words) came.set(lang, words);
        else asked.delete(lang);
      });
    }
    void ask.then((words) => {
      if (live) setGot({ lang, words });
    });
    return () => {
      live = false;
    };
  }, [lang, load]);
  return came.get(lang) ?? (got?.lang === lang ? got.words : null);
}

/** The categories and tags an exception can name: the pages', the articles' and (a store's) the products'. */
export type BoxTerms = {
  page: readonly Term[];
  article: readonly Term[];
  product?: (() => Promise<Term[]>) | null;
};

const WIDTH_STEP = 10;
const SLIDER_MAX = 2400;

/**
 * The Theme tab's box (D1051). For Homer: one check, *Box the whole site*, then its width and the colour around it. For Lisa, under
 * *Exceptions*: pages boxed or not by kind, category or tag, each with a width of its own.
 */
export function SiteBoxFields({
  value,
  onChange,
  load,
  terms,
}: {
  value: SiteBox | null | undefined;
  onChange: (box: SiteBox | null) => void;
  load: LoadWords | undefined;
  terms: BoxTerms;
}) {
  const w = useBoxWords(load);
  const [productTerms, setProductTerms] = useState<Term[]>([]);
  const [open, setOpen] = useState(false);
  // The products' categories and tags, asked once when the exceptions first open.
  const [loaded, setLoaded] = useState(false);
  const toggle = (next: boolean) => {
    setOpen(next);
    if (!next || loaded || !terms.product) return;
    setLoaded(true);
    void terms.product().then(setProductTerms, () => undefined);
  };
  if (!w) return null;
  const box: SiteBox = value ?? { boxed: false };
  const set = (patch: Partial<SiteBox>) => {
    const next: SiteBox = { ...box, ...patch };
    for (const key of Object.keys(next) as (keyof SiteBox)[])
      if (next[key] === undefined) delete next[key];
    onChange(
      !next.boxed &&
        !next.rules?.length &&
        !next.outside &&
        next.width === undefined
        ? null
        : next,
    );
  };
  const rules = box.rules ?? [];
  const setRule = (index: number, rule: BoxRule | null) => {
    const next = rules.flatMap((r, i) =>
      i !== index ? [r] : rule ? [rule] : [],
    );
    set({ rules: next.length > 0 ? next : undefined });
  };
  // Every term once, by id: a store's categories and tags of pages, articles and products.
  const byId = new Map<string, Term>();
  for (const term of [...terms.page, ...terms.article, ...productTerms])
    if (!byId.has(term.id)) byId.set(term.id, term);
  const places = [
    ...BOX_KINDS.map((kind) => ({
      value: `kind:${kind}`,
      label: w.kinds[kind],
    })),
    ...[...byId.values()].map((term) => ({
      value: `term:${term.id}`,
      label: fillWords(term.kind === "tag" ? w.tag : w.category, {
        name: term.name,
      }),
    })),
  ];
  const width = box.width ?? BOX_WIDTH.fallback;

  return (
    <fieldset
      className="flex flex-col gap-4 rounded-md border border-line p-3"
      data-theme-box=""
    >
      <legend className="px-1 text-sm font-medium">{w.legend}</legend>
      <Check
        label={w.boxed}
        hint={w.boxedHint}
        checked={box.boxed}
        onChange={(boxed) => set({ boxed })}
      />
      {(box.boxed || rules.some((rule) => rule.boxed)) && (
        <>
          <span className="-mb-2 text-sm font-medium">{w.width}</span>
          <PixelRange
            label={w.width}
            value={width}
            min={BOX_WIDTH.min}
            max={SLIDER_MAX}
            step={WIDTH_STEP}
            onChange={(next) => set({ width: next })}
          />
          <ColorField
            label={w.outside}
            value={box.outside}
            onChange={(outside) => set({ outside })}
            onClear={() => set({ outside: undefined })}
          />
          {!box.outside && <p className="-mt-2 text-xs text-muted">{w.outsideHint}</p>}
        </>
      )}
      <details
        className="flex flex-col gap-3"
        open={open}
        onToggle={(event) => toggle(event.currentTarget.open)}
      >
        <summary className="cursor-pointer text-sm font-medium">
          {w.exceptions}
          {rules.length > 0 ? ` (${rules.length})` : ""}
        </summary>
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-xs text-muted">{w.exceptionsHint}</p>
          {rules.map((rule, index) => (
            <RuleRow
              key={index}
              w={w}
              rule={rule}
              places={places}
              onChange={(next) => setRule(index, next)}
            />
          ))}
          {rules.length < BOX_RULES_MAX && (
            <Button
              size="dense"
              className="self-start"
              onClick={() =>
                set({
                  rules: [...rules, { kind: "product", boxed: !box.boxed }],
                })
              }
            >
              {w.add}
            </Button>
          )}
        </div>
      </details>
    </fieldset>
  );
}

/** One exception: where (a kind of page, a category or a tag), boxed or full width, and the box's width (the site's unless set). */
function RuleRow({
  w,
  rule,
  places,
  onChange,
}: {
  w: Words;
  rule: BoxRule;
  places: readonly { value: string; label: string }[];
  onChange: (rule: BoxRule | null) => void;
}) {
  const where = rule.term ? `term:${rule.term}` : `kind:${rule.kind}`;
  const own = {
    boxed: rule.boxed,
    ...(rule.width !== undefined && { width: rule.width }),
  };
  return (
    <div
      className="flex flex-col gap-2 rounded-md border border-line p-2"
      data-box-rule=""
    >
      <label className="flex flex-col gap-1 text-xs">
        {w.where}
        <Select
          dense
          value={where}
          onChange={(event) => {
            const [type, id] = event.target.value.split(":") as [
              string,
              string,
            ];
            onChange(
              type === "term"
                ? { ...own, term: id }
                : { ...own, kind: id as BoxRule["kind"] },
            );
          }}
        >
          {/* A term no longer here still shows, by its id, until it is changed or removed. */}
          {!places.some((place) => place.value === where) && (
            <option value={where}>{rule.term}</option>
          )}
          {places.map((place) => (
            <option key={place.value} value={place.value}>
              {place.label}
            </option>
          ))}
        </Select>
      </label>
      <BoxChoiceFields
        w={w}
        value={own}
        onChange={(choice) =>
          onChange(
            choice && {
              ...choice,
              ...(rule.term ? { term: rule.term } : { kind: rule.kind }),
            },
          )
        }
        removable
      />
    </div>
  );
}

/** Boxed or full width, and a width of its own while boxed (empty: the site's). */
function BoxChoiceFields({
  w,
  value,
  onChange,
  removable = false,
}: {
  w: Words;
  value: BoxChoice;
  onChange: (choice: BoxChoice | null) => void;
  removable?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        dense
        aria-label={w.legend}
        value={value.boxed ? "boxed" : "full"}
        onChange={(event) =>
          onChange({ ...value, boxed: event.target.value === "boxed" })
        }
      >
        <option value="boxed">{w.boxedChoice}</option>
        <option value="full">{w.fullChoice}</option>
      </Select>
      {value.boxed && (
        <WidthInput
          w={w}
          value={value.width}
          onChange={(width) =>
            onChange({ boxed: true, ...(width !== undefined && { width }) })
          }
        />
      )}
      {removable && (
        <Button
          kind="link"
          size="dense"
          className="ms-auto"
          onClick={() => onChange(null)}
        >
          {w.remove}
        </Button>
      )}
    </div>
  );
}

/** A width in pixels of its own, or empty for the site's. */
function WidthInput({
  w,
  value,
  onChange,
}: {
  w: Words;
  value: number | undefined;
  onChange: (width: number | undefined) => void;
}) {
  const [text, setText] = useState(value === undefined ? "" : String(value));
  return (
    <label className="flex items-center gap-1 text-xs">
      <TextInput
        dense
        type="number"
        inputMode="numeric"
        min={BOX_WIDTH.min}
        max={BOX_WIDTH.max}
        step={WIDTH_STEP}
        value={text}
        placeholder={w.siteWidth}
        aria-label={w.width}
        onChange={(event) => {
          setText(event.target.value);
          const n = Number(event.target.value);
          if (event.target.value === "") onChange(undefined);
          else if (
            Number.isInteger(n) &&
            n >= BOX_WIDTH.min &&
            n <= BOX_WIDTH.max
          )
            onChange(n);
        }}
        className="w-36"
      />
      {"px"}
    </label>
  );
}

/**
 * A page's own layout (D1051): as the site (Homer's default, nothing kept), boxed or full width; boxed, a width of its own (empty: the
 * site's). It wins over the site's choice and every exception.
 */
export function PageBoxField({
  value,
  onChange,
  load,
  row,
  card,
}: {
  value: BoxChoice | undefined;
  onChange: (box: BoxChoice | undefined) => void;
  load: LoadWords | undefined;
  /** The settings row it is drawn in (the page editor's `PhoneRow`), and its card's classes. */
  row: { change: string; done: string; flat?: boolean };
  card: string;
}) {
  const w = useBoxWords(load);
  if (!w) return null;
  const choice = value === undefined ? "site" : value.boxed ? "boxed" : "full";
  return (
    <PhoneRow title={w.page} sub={w.pageChoices[choice]} {...row}>
      <section className={`${card} gap-2`} data-page-box="">
        <label className="flex flex-col gap-1 text-sm font-medium">
          {w.page}
          <Select
            value={choice}
            onChange={(event) => {
              const next = event.target.value;
              onChange(
                next === "site"
                  ? undefined
                  : {
                      boxed: next === "boxed",
                      ...(next === "boxed" &&
                        value?.width !== undefined && { width: value.width }),
                    },
              );
            }}
          >
            {(["site", "boxed", "full"] as const).map((key) => (
              <option key={key} value={key}>
                {w.pageChoices[key]}
              </option>
            ))}
          </Select>
        </label>
        {value?.boxed && (
          <WidthInput
            w={w}
            value={value.width}
            onChange={(width) =>
              onChange({ boxed: true, ...(width !== undefined && { width }) })
            }
          />
        )}
        <p className="text-xs text-muted">{w.pageHint}</p>
      </section>
    </PhoneRow>
  );
}

/**
 * What a page, article or product layout is for the boxed site (D1051): its kind, categories, tags and own choice, with the site's
 * box as saved, so the builder's canvas draws the box the site would (`boxOf()`); null for any other kind of page.
 */
export function useCanvasBox(
  type: string,
  content: { categories?: string[]; tags?: string[]; box?: BoxChoice },
  site: SiteBox | undefined,
): { kind: BoxKind; terms: string[]; own?: BoxChoice; site?: SiteBox } | null {
  const kind: BoxKind | null = type === "page" ? "page" : type === "article" ? "article" : type === "product_layout" ? "product" : null;
  const { categories, tags, box } = content;
  return useMemo(() => (kind ? { kind, terms: [...(categories ?? []), ...(tags ?? [])], own: box, site } : null), [kind, categories, tags, box, site]);
}
