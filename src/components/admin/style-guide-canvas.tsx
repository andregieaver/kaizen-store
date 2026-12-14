import type { ReactNode } from "react";

import { ScopedCss } from "@/components/custom-css";
import { FontLinks } from "@/components/font-links";
import { PageArticle } from "@/components/page-article";
import { PreviewBreakpoints } from "@/components/part-styles";
import { fillWords } from "@/lib/admin-fill";
import type { DesignMessages } from "@/lib/admin-messages/design.en";
import type { StyleGuideMessages } from "@/lib/admin-messages/style-guide.en";
import { breakpointsOf } from "@/lib/breakpoints";
import { gradientSwatch } from "@/lib/colour-library";
import { HOVER_DURATION_DEFAULT, type HoverEase } from "@/lib/hover-timing";
import { newPageContent, type ButtonBlock, type HeadingBlock, type HeadingLevel, type PageBlock, type PageContent, type RichTextBlock } from "@/lib/page-content";
import { PALETTE_VARIABLES, readingPairs, shownSets, type ReadingLevel } from "@/lib/style-guide";
import { ASPECT, BUTTON_RADIUS, CARD_RADIUS, FIELD_RADIUS, PALETTE_KEYS, themeAttributes, themeCss, WIDTH, type ThemeSettings } from "@/lib/theme";
import { themeFontFamilies, type ThemeElements } from "@/lib/theme-elements";
import { siteFontStyle } from "@/server/fonts";

import { MeasuredSpec } from "./style-guide-spec";

type Words = StyleGuideMessages;
type Specimen = "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "p" | "list" | "button";

/** The element of a specimen whose type the browser is asked about: the heading, the paragraph, a list's first point, the first button. */
const MEASURED: Record<Specimen, string> = { h1: "h1", h2: "h2", h3: "h3", h4: "h4", h5: "h5", h6: "h6", p: "p", list: "li", button: "a" };
const LEVELS: Record<string, HeadingLevel> = { h1: 1, h2: 2, h3: 3, h4: 4, h5: 5, h6: 6 };

/** One specimen as a page of one row, so the page's own drawing (and the theme's elements, D182) draws it as the site would. */
function specimenContent(kind: Specimen, w: Words): PageContent {
  const id = `sg-${kind}`;
  const text = (words: string) => [{ type: "text" as const, text: words }];
  const blocks: PageBlock[] =
    kind === "p"
      ? [{ id, type: "richText", doc: { type: "doc", content: [{ type: "paragraph", content: text(w.specimen.paragraph) }] } } satisfies RichTextBlock]
      : kind === "list"
        ? [{ id, type: "richText", doc: { type: "doc", content: [{ type: "bulletList", content: w.specimen.list.map((point) => ({ type: "listItem" as const, content: [{ type: "paragraph" as const, content: text(point) }] })) }] } } satisfies RichTextBlock]
        : kind === "button"
          ? (["filled", "outline", "text"] as const).map((variant) => ({ id: `${id}-${variant}`, type: "button", label: w.specimen[variant], href: "#", variant }) satisfies ButtonBlock)
          : [{ id, type: "heading", text: w.specimen.heading, level: LEVELS[kind] } satisfies HeadingBlock];
  // The buttons side by side, as a row of three; every other specimen in one column.
  const layout = kind === "button" ? "3" : "1";
  return {
    ...newPageContent(),
    rows: [{ id: `${id}-row`, type: "row", layout, columns: blocks.map((block, i) => ({ id: `${id}-col-${i}`, blocks: [block] })) }],
  };
}

const LEVEL_CLASS: Record<ReadingLevel, string> = { AAA: "", AA: "", large: "", low: "font-medium underline underline-offset-4" };

/**
 * What only this page draws, in its own sheet rather than as utility classes, which would join the stylesheet every page loads: the
 * swatches seven abreast on a wide screen, a wavy line under a pair that reads poorly, the specimens without their row's padding, the
 * sections' wider margin, and the hover demo, which plays the site's hover timing (D206).
 */
const GUIDE_CSS = [
  "@media (min-width:96rem){[data-sg-swatches]{grid-template-columns:repeat(7,minmax(0,1fr))}}",
  "[data-sg-low]{text-decoration-style:wavy}",
  "[data-sg-specimen] :is(article,section){padding-block:0}",
  "@media (min-width:40rem){[data-sg-section]{padding-inline:2.5rem}}",
  "[data-sg-hover]{transition:transform var(--kz-hover-dur,200ms) var(--kz-hover-ease,ease),background-color var(--kz-hover-dur,200ms) var(--kz-hover-ease,ease)}",
  "[data-sg-hover]:hover{transform:translateX(3rem);background-color:var(--accent)}",
  "@media (prefers-reduced-motion:reduce){[data-sg-hover]{transition:none}}",
].join("");

/**
 * A theme as a style guide (D976): its colours with their values and variables, how well text reads on them, its fonts, every heading,
 * text, list and button drawn by the page's own drawing with the theme's elements, its corners, widths and screen sizes, and its hover,
 * all in the site's own look (its colours, fonts and CSS, kept inside the box as the admin's previews keep a site's, D100). The specimens
 * are pictures: inert and hidden from screen readers, which read the names and values beside them. Used for a store and for Kaizena
 * Flow's own site (`owner` null).
 */
export function StyleGuideCanvas({
  settings,
  customCss,
  owner,
  words: w,
  colourNames,
  readability,
  eases,
}: {
  settings: ThemeSettings;
  customCss: string;
  owner: string | null;
  words: Words;
  colourNames: DesignMessages["editor"]["palette"];
  readability: DesignMessages["readability"];
  eases: Record<HoverEase, string>;
}) {
  const sets = shownSets(settings);
  const library = settings.library ?? { colours: [], gradients: [] };
  // The specimens without the row element (its spacing and background would frame each one): the rest of the theme's elements stand.
  const elements: ThemeElements | undefined = settings.elements && Object.fromEntries(Object.entries(settings.elements).filter(([key]) => key !== "row"));
  const place = { pageId: null, owner, theme: { elements, sections: undefined } };
  const sizes = breakpointsOf(settings);
  const ratio = (value: number) => `${value.toFixed(1).replace(".", readability.decimal)}:1`;
  const duration = settings.hover?.duration ?? HOVER_DURATION_DEFAULT;
  const specimens: Specimen[] = ["h1", "h2", "h3", "h4", "h5", "h6", "p", "list", "button"];
  return (
    <div
      {...themeAttributes(settings)}
      data-theme-canvas=""
      data-theme-preview=""
      style={siteFontStyle(settings.fonts)}
      className="overflow-hidden rounded-xl border border-line bg-background text-foreground"
    >
      <FontLinks families={themeFontFamilies(settings)} />
      <style>{themeCss(settings, "[data-theme-canvas]")}</style>
      <style>{GUIDE_CSS}</style>
      <div data-site-css="" className="divide-y divide-border [contain:paint]">
        <ScopedCss css={[customCss]} root="[data-site-css]" />
        <PreviewBreakpoints owner={owner} />

        <Section id="sg-colours" title={w.colours} hint={w.coloursHint}>
          {sets.map((set) => (
            <div key={set} className={`kz-on-${set} rounded-lg border border-border bg-background p-4 text-foreground sm:p-6`}>
              <h3 className="text-base font-medium">{w.sets[set]}</h3>
              <ul data-sg-swatches="" className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {PALETTE_KEYS.map((key) => (
                  <li key={key} className="flex min-w-0 flex-col gap-1">
                    <span aria-hidden className="mb-1 h-16 rounded-md border border-border" style={{ backgroundColor: settings[set][key] }} />
                    <span className="text-sm font-medium">{colourNames[key].name}</span>
                    <span className="font-mono text-xs select-all">{settings[set][key]}</span>
                    <span className="font-mono text-xs text-muted select-all">{`var(${PALETTE_VARIABLES[key]})`}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {library.colours.length > 0 && (
            <div>
              <h3 className="text-base font-medium">{w.saved}</h3>
              <ul className="mt-3 flex flex-wrap gap-4">
                {library.colours.map((colour) => (
                  <li key={colour.id} className="flex w-28 flex-col gap-1">
                    <span aria-hidden className="mb-1 h-12 rounded-md border border-border" style={{ backgroundColor: colour.color }} />
                    <span className="truncate text-sm">{colour.name}</span>
                    <span className="font-mono text-xs text-muted select-all">{colour.color}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {library.gradients.length > 0 && (
            <div>
              <h3 className="text-base font-medium">{w.gradients}</h3>
              <ul className="mt-3 flex flex-wrap gap-4">
                {library.gradients.map((gradient) => (
                  <li key={gradient.id} className="flex w-40 flex-col gap-1">
                    <span aria-hidden className="mb-1 h-12 rounded-md border border-border" style={gradientSwatch(gradient)} />
                    <span className="truncate text-sm">{gradient.name}</span>
                    <span className="font-mono text-xs text-muted">{gradient.colors.join(" → ")}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>

        <Section id="sg-reading" title={w.reading} hint={w.readingHint}>
          {sets.map((set) => (
            <div key={set}>
              {sets.length > 1 && <h3 className="text-base font-medium">{w.sets[set]}</h3>}
              <ul className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {readingPairs(settings[set]).map((pair) => (
                  <li key={pair.key} className="flex flex-col gap-2">
                    <span aria-hidden className="flex h-24 flex-col justify-center rounded-md border border-border px-4" style={{ backgroundColor: pair.on, color: pair.text }}>
                      <span className="text-2xl">{w.pair}</span>
                      <span className="truncate text-sm">{w.sample}</span>
                    </span>
                    <span className="text-sm">{readability.pairs[pair.key]}</span>
                    <span className="text-sm">
                      <span className="tabular-nums">{ratio(pair.ratio)}</span> · <span className={LEVEL_CLASS[pair.level]} data-sg-low={pair.level === "low" ? "" : undefined}>{w.levels[pair.level]}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Section>

        <Section id="sg-type" title={w.type} hint={w.typeHint}>
          <div className="grid gap-4 sm:grid-cols-2">
            {(["heading", "body"] as const).map((role) => (
              <div key={role} className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-5">
                <span className="text-sm text-muted">{w.fonts[role]}</span>
                <span aria-hidden className="text-5xl leading-tight" style={role === "heading" ? { fontFamily: "var(--site-heading-font, inherit)" } : undefined}>
                  {w.letters}
                </span>
                <span className="text-sm">{settings.fonts[role] ?? w.fonts.device}</span>
              </div>
            ))}
          </div>
          <ul className="flex flex-col divide-y divide-border">
            {specimens.map((kind) => (
              <li key={kind} className="grid items-center gap-x-6 gap-y-2 py-4 md:grid-cols-[15rem_minmax(0,1fr)]">
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">{w.names[kind]}</span>
                  <span className="font-mono text-xs text-muted">
                    <MeasuredSpec target={`[data-sg-specimen="${kind}"] ${MEASURED[kind]}`} device={w.fonts.device} />
                  </span>
                </span>
                {/* A picture of the specimen: nothing in it can be pressed, focused or read out. */}
                <div inert aria-hidden data-sg-specimen={kind} className="pointer-events-none min-w-0 select-none">
                  <PageArticle content={specimenContent(kind, w)} place={place} inAdmin />
                </div>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="sg-shapes" title={w.shapes}>
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <Shape name={w.buttonCorners} value={BUTTON_RADIUS[settings.buttons.corners]} variable="--button-radius">
              <span aria-hidden className="button-primary inline-flex h-11 items-center px-6 text-sm">{w.specimen.filled}</span>
            </Shape>
            <Shape name={w.cardCorners} value={CARD_RADIUS[settings.corners.cards]} variable="--radius-lg">
              <span aria-hidden className="block h-24 w-36 rounded-lg border border-border bg-surface" />
            </Shape>
            <Shape name={w.fieldCorners} value={FIELD_RADIUS[settings.corners.fields]} variable="--radius-md">
              <span aria-hidden className="flex h-11 w-48 items-center rounded-md border border-border bg-background px-3 text-sm text-muted">{w.field}</span>
            </Shape>
            <Shape name={w.cardPicture} value={ASPECT[settings.productCards.image]} variable="--card-aspect">
              <span aria-hidden className="block w-24 rounded-lg bg-surface" style={{ aspectRatio: "var(--card-aspect)" }} />
            </Shape>
          </ul>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{w.contentWidth}</span>
            <span className="font-mono text-xs select-all">{settings.layout.maxWidth ? `${settings.layout.maxWidth}px` : WIDTH[settings.layout.width]}</span>
            <span className="font-mono text-xs text-muted select-all">var(--content-width)</span>
            <span aria-hidden className="block h-2 max-w-(--content-width) rounded-full bg-accent" />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{w.screens}</span>
            <ol className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
              {(["md", "lg", "xl"] as const).map((size) => (
                <li key={size} className="tabular-nums">
                  {fillWords(w.screenNames[size], { px: `${sizes[size]}px` })}
                </li>
              ))}
            </ol>
          </div>
        </Section>

        <Section id="sg-hover" title={w.hover} hint={w.hoverHint}>
          <div className="flex items-center gap-6">
            {/* Plays the site's hover timing (D206): its time and easing, as every hover change of the site does (GUIDE_CSS). */}
            <span aria-hidden data-sg-hover="" className="block size-20 rounded-lg bg-surface" />
            <span className="text-sm tabular-nums">
              {settings.hover?.ease ? fillWords(w.hoverSet, { ms: duration, ease: eases[settings.hover.ease] }) : fillWords(w.hoverDefault, { ms: duration })}
            </span>
          </div>
        </Section>
      </div>
    </div>
  );
}

function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} data-sg-section="" className="flex flex-col gap-6 px-5 py-10">
      <header className="flex flex-col gap-1">
        <h2 id={id} className="text-2xl">
          {title}
        </h2>
        {hint && <p className="max-w-2xl text-sm text-muted">{hint}</p>}
      </header>
      {children}
    </section>
  );
}

function Shape({ name, value, variable, children }: { name: string; value: string; variable: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-1">
      <span className="mb-2 flex h-28 items-center">{children}</span>
      <span className="text-sm font-medium">{name}</span>
      <span className="font-mono text-xs select-all">{value}</span>
      <span className="font-mono text-xs text-muted select-all">{`var(${variable})`}</span>
    </li>
  );
}
