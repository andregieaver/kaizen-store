"use client";

import { useId, useState } from "react";

import { fillWords } from "@/lib/admin-fill";
import { HOVER_DURATION_DEFAULT } from "@/lib/hover-timing";
import { CONTENT_MAX_MAX, CONTENT_MAX_MIN, ROW_PADDING, type PageRow, type PartBase } from "@/lib/page-content";
import { setAt, spacingAt, viewAt } from "@/lib/responsive";
import { SECTION_STYLE_NAME, SECTION_STYLES_MAX, isCoreSectionStyle, sectionStyleChoices } from "@/lib/section-styles";
import { type ThemeSettings, type ThemeTabValue } from "@/lib/theme";
import { THEME_ELEMENT_KEYS, elementAsPart, elementFromPart, sectionStylesSchema, themeElementsSchema, type ThemeElementKey } from "@/lib/theme-elements";
import { useAdminText } from "./admin-text";
import { ColorField } from "./block-fields";
import { type InstallFont } from "./font-picker";
import { ButtonHoverField, HoverTimingFields } from "./hover-fields";
import { BackgroundAtSize, FrameFields, RowWidthChoices, SpacingFields } from "./lazy/builder-fields";
import { useStyleName } from "./page-builder-fields-base";
import type { PageOwnerContext } from "./page-context";
import { PixelRange } from "./pixel-range";
import { SiteBoxFields, type BoxTerms } from "./site-box-fields";
import { SizeSwitch, useSizeEdit } from "./responsive-edit";
import { TypographyFields } from "./typography-fields";

/**
 * The Theme tab (D182): the store's look for its rows, headings, paragraphs, lists and buttons, its content width and body
 * background, beside the building blocks. Its own module, fetched when the tab is first opened (D978): the builder's first scripts
 * carry only the tab.
 */

/** The content widths a theme chooses between, in pixels (`theme.ts`' Narrow, Normal and Wide in rem). */
const PRESET_WIDTHS = { narrow: 896, normal: 1024, wide: 1280 } as const;

const withElement = (value: ThemeTabValue, key: ThemeElementKey, element: ThemeTabValue["elements"][ThemeElementKey], scope = SITE_SCOPE): ThemeTabValue => {
  const elements = { ...(scope === SITE_SCOPE ? value.elements : (value.sections?.[scope] ?? {})) };
  if (element) elements[key] = element;
  else delete elements[key];
  if (scope === SITE_SCOPE) return { ...value, elements };
  // A section style's elements (D242): one that says nothing is left out.
  const sections = { ...(value.sections ?? {}) };
  if (Object.keys(elements).length > 0) sections[scope] = elements;
  else delete sections[scope];
  return { ...value, sections };
};

/** The Theme tab's elements are the whole site's unless a section style is chosen (D242). */
const SITE_SCOPE = "";

/**
 * The theme's settings for a store's rows, headings, paragraphs, lists and buttons, and its content width and body
 * background, in the page builder's sidebar beside the building blocks. What is set here is the store's look for all of
 * its pages (a part's own setting wins where it sets one); it is drawn on the canvas at once and kept with Save.
 */
export function ThemePanel({
  value,
  saved,
  settings,
  onChange,
  onSave,
  install,
  box,
}: {
  /** The boxed site's words and the categories and tags its exceptions can name (D1051); absent: no box settings (a unit test). */
  box?: { load: PageOwnerContext["panelWords"]; terms: BoxTerms };
  value: ThemeTabValue;
  saved: ThemeTabValue;
  settings: ThemeSettings;
  onChange: (value: ThemeTabValue) => void;
  /** Saves it; the problems that stopped it, or null once saved. */
  onSave: () => Promise<string[] | null>;
  install: InstallFont;
}) {
  const { size } = useSizeEdit();
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const dirty = JSON.stringify(value) !== JSON.stringify(saved);
  const preset = PRESET_WIDTHS[settings.layout.width];
  const showLight = settings.mode !== "dark" || settings.visitorSwitch;
  const showDark = settings.mode !== "light" || settings.visitorSwitch;

  const [scope, setScope] = useState(SITE_SCOPE);
  const [newStyle, setNewStyle] = useState("");
  const w = useAdminText("builder");
  const tw = w.theme;
  const styleName = useStyleName();
  const styles = sectionStyleChoices(value.sections);
  const scoped = scope === SITE_SCOPE ? value.elements : (value.sections?.[scope] ?? {});
  const save = async () => {
    const checked = themeElementsSchema.safeParse(value.elements);
    const sections = sectionStylesSchema.safeParse(value.sections ?? {});
    if (!checked.success || !sections.success) {
      setProblems([...new Set([...(checked.error?.issues ?? []), ...(sections.error?.issues ?? [])].map((issue) => issue.message))]);
      setDone(false);
      return;
    }
    setBusy(true);
    setProblems([]);
    setDone(false);
    try {
      const failed = await onSave();
      if (failed) setProblems(failed);
      else setDone(true);
    } catch {
      setProblems([tw.couldNotSave]);
    } finally {
      setBusy(false);
    }
  };
  const change = (next: ThemeTabValue) => {
    setDone(false);
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-4" data-theme-panel="">
      <p className="text-xs text-muted">{tw.intro}</p>
      <div className="flex items-center gap-1 text-sm">
        <SizeSwitch label={w.sidebar.theme} />
        <span className="text-muted">{fillWords(tw.editedAt, { size: w.sizes[size] })}</span>
      </div>

      <fieldset className="flex flex-col gap-4 rounded-md border border-border p-3">
        <legend className="px-1 text-sm font-medium">{tw.page}</legend>
        <ContentWidthField value={value.maxWidth} presetWidth={preset} onChange={(maxWidth) => change({ ...value, maxWidth })} />
        {showLight && (
          <ColorField
            label={settings.mode === "light" || !showDark ? tw.body : tw.bodyLight}
            value={value.background.light}
            onChange={(light) => change({ ...value, background: { ...value.background, light } })}
          />
        )}
        {showDark && (
          <ColorField
            label={showLight ? tw.bodyDark : tw.body}
            value={value.background.dark}
            onChange={(dark) => change({ ...value, background: { ...value.background, dark } })}
          />
        )}
      </fieldset>

      {box && <SiteBoxFields value={value.box} onChange={(next) => change({ ...value, box: next })} load={box.load} terms={box.terms} />}

      <fieldset className="flex flex-col gap-4 rounded-md border border-border p-3" data-theme-hover="">
        <legend className="px-1 text-sm font-medium">{tw.hover}</legend>
        <HoverTimingFields
          value={value.hover}
          inherited={fillWords(tw.hoverInherited, { ms: HOVER_DURATION_DEFAULT })}
          onChange={(timing) => change({ ...value, hover: { ...(value.hover?.button && { button: value.hover.button }), ...timing } })}
        />
        <ButtonHoverField
          value={value.hover?.button}
          emptyLabel={tw.fade}
          onChange={(button) => change({ ...value, hover: { ...value.hover, button } })}
        />
        <p className="text-xs text-muted">{tw.hoverHint}</p>
      </fieldset>

      <fieldset className="flex flex-col gap-2 rounded-md border border-border p-3" data-theme-scope="">
        <legend className="px-1 text-sm font-medium">{tw.elementsFor}</legend>
        <select
          aria-label={tw.elementsFor}
          value={scope}
          onChange={(event) => setScope(event.target.value)}
          className="min-h-10 rounded-md border border-border bg-background px-2 text-sm"
        >
          <option value={SITE_SCOPE}>{tw.wholeSite}</option>
          {styles.map((name) => (
            <option key={name} value={name}>
              {fillWords(tw.sectionStyle, { name: styleName(name) })}
              {value.sections?.[name] ? ` ${tw.set}` : ""}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted">
          {scope === SITE_SCOPE
            ? tw.siteScope
            : `${isCoreSectionStyle(scope) ? tw.coreHints[scope] : tw.ownStyle} ${tw.styleScope}`}
        </p>
        {scope === SITE_SCOPE && styles.length < SECTION_STYLES_MAX && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs">
              {tw.newStyle}
              <input
                value={newStyle}
                onChange={(event) => setNewStyle(event.target.value.toLowerCase())}
                placeholder={"banner"}
                className="min-h-9 w-36 rounded-md border border-border bg-background px-2 text-sm"
              />
            </label>
            <button
              type="button"
              disabled={!SECTION_STYLE_NAME.test(newStyle) || styles.includes(newStyle)}
              onClick={() => {
                setScope(newStyle);
                setNewStyle("");
              }}
              className="min-h-9 rounded-md border border-border px-3 text-sm disabled:opacity-50"
            >
              {tw.addStyle}
            </button>
          </div>
        )}
      </fieldset>

      <div className="flex flex-col gap-2">
        {THEME_ELEMENT_KEYS.map((key) => (
          <ThemeElementSection
            key={`${scope}:${key}`}
            elementKey={key}
            element={scoped[key]}
            onChange={(element) => change(withElement(value, key, element, scope))}
            install={install}
          />
        ))}
      </div>

      <div className="sticky bottom-0 -mx-4 -mb-4 flex flex-col gap-2 border-t border-border bg-background px-4 py-3">
        {problems.length > 0 && (
          <ul role="alert" className="list-disc pl-5 text-sm text-red-700 dark:text-red-400">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={save}
            disabled={busy || !dirty}
            aria-busy={busy}
            className="min-h-10 rounded-md bg-foreground px-4 text-sm font-medium text-background disabled:opacity-50"
          >
            {busy ? w.savedPart.saving : tw.save}
          </button>
          <button
            type="button"
            onClick={() => change(structuredClone(saved))}
            disabled={busy || !dirty}
            className="min-h-10 rounded-md border border-border px-4 text-sm disabled:opacity-50"
          >
            {tw.undo}
          </button>
          <span role="status" className="text-sm text-muted">
            {dirty ? tw.notSaved : done ? tw.saved : ""}
          </span>
        </div>
      </div>
    </div>
  );
}

/** The content's largest width in pixels, for every row that sets none of its own; empty is the theme's Narrow, Normal or Wide. */
function ContentWidthField({ value, presetWidth, onChange }: { value: number | null; presetWidth: number; onChange: (value: number | null) => void }) {
  const id = useId();
  const [text, setText] = useState(value === null ? "" : String(value));
  const invalid = text !== "" && !(Number(text) >= CONTENT_MAX_MIN && Number(text) <= CONTENT_MAX_MAX);
  const w = useAdminText("builder");
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {w.row.maxWidth} <span className="font-normal text-muted">({fillWords(w.row.pixelsRange, { min: CONTENT_MAX_MIN, max: CONTENT_MAX_MAX })})</span>
      </label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={CONTENT_MAX_MIN}
        max={CONTENT_MAX_MAX}
        placeholder={String(presetWidth)}
        value={text}
        aria-invalid={invalid}
        aria-describedby={`${id}-hint`}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          const number = Math.round(Number(next));
          if (next === "") onChange(null);
          else if (number >= CONTENT_MAX_MIN && number <= CONTENT_MAX_MAX) onChange(number);
        }}
        className="min-h-10 w-32 rounded-md border border-border bg-background px-2 text-sm"
      />
      <PixelRange
        value={value ?? presetWidth}
        min={CONTENT_MAX_MIN}
        max={CONTENT_MAX_MAX}
        step={8}
        label={fillWords(w.row.slider, { what: w.row.maxWidth })}
        onChange={(next) => {
          setText(String(next));
          onChange(next);
        }}
        className="max-w-64"
      />
      <p id={`${id}-hint`} className="text-xs text-muted">
        {fillWords(w.theme.widthHint, { n: presetWidth })}
      </p>
    </div>
  );
}

/** One element of the theme (a row, a heading level, paragraphs, lists or buttons) in a folding section; its fields are made when it is opened. */
function ThemeElementSection({
  elementKey,
  element,
  onChange,
  install,
}: {
  elementKey: ThemeElementKey;
  element: ThemeTabValue["elements"][ThemeElementKey];
  onChange: (element: ThemeTabValue["elements"][ThemeElementKey]) => void;
  install: InstallFont;
}) {
  const [open, setOpen] = useState(false);
  const w = useAdminText("builder");
  const { name, hint } = useAdminText("builderPanel").elements[elementKey];
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)} className="rounded-md border border-border" data-theme-element={elementKey}>
      <summary className="flex min-h-10 cursor-pointer items-center justify-between gap-2 px-3 text-sm font-medium">
        {name}
        {element && <span className="rounded bg-surface px-1.5 py-0.5 text-xs font-normal text-muted">{w.theme.setMark}</span>}
      </summary>
      {open && (
        <div className="flex flex-col gap-4 border-t border-border p-3">
          <p className="text-xs text-muted">{hint}</p>
          <ThemeElementFields elementKey={elementKey} element={element} onChange={onChange} install={install} />
          {element && (
            <button type="button" onClick={() => onChange(undefined)} className="min-h-9 self-start rounded-md border border-border px-3 text-sm">
              {fillWords(w.theme.clear, { name })}
            </button>
          )}
        </div>
      )}
    </details>
  );
}

/**
 * An element's fields: the same Typography, spacing, border, corners and shadow as the part it stands for has (a heading's, a
 * row's), each at the screen size being edited, and a row's colour. The element is edited as a part of that kind.
 */
function ThemeElementFields({
  elementKey,
  element,
  onChange,
  install,
}: {
  elementKey: ThemeElementKey;
  element: ThemeTabValue["elements"][ThemeElementKey];
  onChange: (element: ThemeTabValue["elements"][ThemeElementKey]) => void;
  install: InstallFont;
}) {
  const { size } = useSizeEdit();
  const part = elementAsPart(elementKey, element);
  const asPart = part as unknown as PartBase;
  const patch = (changes: Partial<PartBase>) => onChange(elementFromPart({ ...part, ...changes }));
  const sizedPatch = (changes: Partial<PartBase>) => patch(setAt(asPart, size, changes));
  const row = elementKey === "row";
  const heading = elementKey.startsWith("h") && elementKey.length === 2;
  const background = element?.background;
  const w = useAdminText("builder");
  return (
    <>
      {row && (
        <div className="flex flex-col gap-4">
          <RowWidthChoices
            width={element?.width ?? "content"}
            contentWidth={element?.contentWidth ?? "content"}
            // The theme says only what differs from the default: a row that keeps to the content's width needs nothing said.
            onWidth={(next) => patch({ width: next === "full" ? "full" : undefined, ...(next === "content" && { contentWidth: undefined }) } as Partial<PartBase>)}
            onContentWidth={(next) => patch({ contentWidth: next === "full" ? "full" : undefined } as Partial<PartBase>)}
          />
          <p className="text-xs text-muted">{w.theme.rowWidths}</p>
        </div>
      )}
      <TypographyFields
        part={part}
        familyDefault={heading ? w.dialogs.fonts.heading : w.dialogs.fonts.body}
        install={install}
        onChange={(changes) => patch(changes as Partial<PartBase>)}
      />
      <SpacingFields
        value={spacingAt(asPart, size)}
        defaults={row ? { padding: ROW_PADDING } : undefined}
        sized={{ part: asPart, onPatch: patch }}
        onChange={(style) => {
          const own = style.margin || style.padding ? style : undefined;
          if (size === "xl") patch({ style: own });
          else sizedPatch({ style });
        }}
      />
      <FrameFields value={viewAt(asPart, size)} sized={{ part: asPart, onPatch: patch }} onChange={sizedPatch} />
      {row &&
        (size === "xl" ? (
          <div className="flex flex-col gap-4 border-t border-border pt-4">
            <ColorField
              label={w.background.colour}
              value={background?.color}
              placeholder={w.background.kinds.none}
              onChange={(color) => patch({ background: { type: "color", color, ...(background?.opacity !== undefined && { opacity: background.opacity }) } } as Partial<PartBase>)}
              onClear={() => patch({ background: undefined } as Partial<PartBase>)}
              opacity={
                background
                  ? { value: background.opacity, onChange: (opacity) => patch({ background: { ...background, opacity } } as Partial<PartBase>) }
                  : undefined
              }
            />
          </div>
        ) : (
          <div className="border-t border-border pt-4">
            <BackgroundAtSize key={size} part={asPart as unknown as PageRow} size={size} onChange={sizedPatch} onPatch={patch} />
          </div>
        ))}
    </>
  );
}
