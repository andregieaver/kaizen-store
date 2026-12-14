import { breakpointsOf } from "./breakpoints";
import { HOVER_DURATION_DEFAULT, type HoverEase } from "./hover-timing";
import { ASPECT, BUTTON_RADIUS, CARD_RADIUS, contrastRatio, FIELD_RADIUS, HEADING_WEIGHTS, PALETTE_KEYS, themeCss, WIDTH, type Palette, type PaletteKey, type ThemeSettings } from "./theme";
import { THEME_ELEMENT_KEYS, type ThemeElementKey } from "./theme-elements";
import { typographyAt } from "./typography";

/**
 * A theme's style guide (D976): what the Style guide page shows of it and the files it downloads, worked out from the theme's settings
 * alone. Pure, for the server and the browser. The page draws the theme itself (its colours, fonts, headings, text and buttons as the
 * site draws them); this module gives the facts beside it: each colour's variable, which pairs read well together, and the tokens.
 */

/** The CSS variable each colour of a set is on the site (`themeCss()`), named as the theme editor names the colour. */
export const PALETTE_VARIABLES: Record<PaletteKey, string> = {
  background: "--background",
  surface: "--surface",
  text: "--foreground",
  muted: "--muted",
  border: "--border",
  accent: "--accent",
  accentText: "--accent-foreground",
};

/** The pairs a visitor reads: text on what it sits on. */
export const READING_PAIRS = [
  { key: "textOnBackground", text: "text", on: "background" },
  { key: "mutedOnBackground", text: "muted", on: "background" },
  { key: "textOnSurface", text: "text", on: "surface" },
  { key: "textOnAccent", text: "accentText", on: "accent" },
] as const satisfies readonly { key: string; text: PaletteKey; on: PaletteKey }[];
export type ReadingPairKey = (typeof READING_PAIRS)[number]["key"];

/** WCAG's levels for body text: AAA from 7:1, AA from 4.5:1, large text only from 3:1. */
export type ReadingLevel = "AAA" | "AA" | "large" | "low";
export const readingLevel = (ratio: number): ReadingLevel => (ratio >= 7 ? "AAA" : ratio >= 4.5 ? "AA" : ratio >= 3 ? "large" : "low");

/** Each reading pair of a colour set, with its contrast rounded down to one decimal (4.49 is not 4.5) and its level. */
export function readingPairs(palette: Palette): { key: ReadingPairKey; text: string; on: string; ratio: number; level: ReadingLevel }[] {
  return READING_PAIRS.map(({ key, text, on }) => {
    const ratio = contrastRatio(palette[text], palette[on]);
    return { key, text: palette[text], on: palette[on], ratio: Math.floor(ratio * 10) / 10, level: readingLevel(ratio) };
  });
}

/** Which colour sets the site shows: one, or both where it follows the visitor's device or lets them choose. */
export const shownSets = (settings: Pick<ThemeSettings, "mode" | "visitorSwitch">): ("light" | "dark")[] =>
  settings.mode === "auto" || settings.visitorSwitch ? ["light", "dark"] : [settings.mode];

// ---------------------------------------------------------------------------
// Tokens (the Design Tokens Community Group's format, 2025.10)
// ---------------------------------------------------------------------------

type Token = { $type: string; $value: unknown; $description?: string };
type Group = { [name: string]: Token | Group | string | undefined };

/** A CSS length of the theme's tables (`0`, `0.375rem`, `9999px`) as a dimension token's value: px or rem, as the format allows. */
export function dimension(css: string): { value: number; unit: "px" | "rem" } | null {
  if (css === "0") return { value: 0, unit: "px" };
  const match = /^(-?\d+(?:\.\d+)?)(px|rem)$/.exec(css);
  return match ? { value: Number(match[1]), unit: match[2] as "px" | "rem" } : null;
}

const dimensionToken = (css: string, description?: string): Token | undefined => {
  const value = dimension(css);
  return value ? { $type: "dimension", $value: value, ...(description && { $description: description }) } : undefined;
};

/** `#rrggbb` as the format's colour: sRGB components from 0 to 1, and the hex kept for tools that read only that. */
export function colourValue(hex: string): { colorSpace: "srgb"; components: [number, number, number]; hex: string } {
  const channel = (i: number) => Math.round((parseInt(hex.slice(i, i + 2), 16) / 255) * 10000) / 10000;
  return { colorSpace: "srgb", components: [channel(1), channel(3), channel(5)], hex: hex.toLowerCase() };
}

const colourToken = (hex: string, description?: string): Token => ({ $type: "color", $value: colourValue(hex), ...(description && { $description: description }) });

/** The easings of `hover-timing.ts` as the format's four numbers (CSS's keywords as the curves they stand for). */
const EASE_CURVES: Record<HoverEase, [number, number, number, number]> = {
  ease: [0.25, 0.1, 0.25, 1],
  "ease-out": [0, 0, 0.58, 1],
  "ease-in-out": [0.42, 0, 0.58, 1],
  linear: [0, 0, 1, 1],
  smooth: [0.4, 0, 0.2, 1],
  snappy: [0.22, 1, 0.36, 1],
  springy: [0.34, 1.56, 0.64, 1],
};

/** What a theme element (D182) sets for its text at Extra large, the size a theme is made at, as tokens: only what the format can say. */
function elementTypography(settings: ThemeSettings, key: ThemeElementKey): Group | undefined {
  const element = settings.elements?.[key];
  if (!element) return undefined;
  const set = typographyAt(element, "text", "xl");
  const out: Group = {};
  if (set.family) out.fontFamily = { $type: "fontFamily", $value: set.family };
  if (set.weight) out.fontWeight = { $type: "fontWeight", $value: set.weight };
  if (set.size && (set.size.unit === "px" || set.size.unit === "rem")) out.fontSize = { $type: "dimension", $value: { value: set.size.value, unit: set.size.unit } };
  if (set.lineHeight && set.lineHeight.unit === "") out.lineHeight = { $type: "number", $value: set.lineHeight.value };
  if (set.letterSpacing && set.letterSpacing.unit === "px") out.letterSpacing = { $type: "dimension", $value: { value: set.letterSpacing.value, unit: "px" } };
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * The theme's tokens in the Design Tokens Community Group's format (2025.10), for Figma's token plugins, Style Dictionary and the like:
 * each colour of both sets with the site's variable in its description, the saved colours, the fonts, the corners, the content's width,
 * the screen sizes, the product pictures' shape, the heading weight, the hover timing and what the theme's elements set for their text.
 * Only what the theme says: nothing is guessed, and a value the format cannot hold (a font size in `vw`) is left out.
 */
export function designTokens(settings: ThemeSettings, name: string): Group {
  const set = (palette: Palette): Group => Object.fromEntries(PALETTE_KEYS.map((key) => [key, colourToken(palette[key], `var(${PALETTE_VARIABLES[key]})`)]));
  const saved = settings.library?.colours ?? [];
  const sizes = breakpointsOf(settings);
  const typography = Object.fromEntries(
    THEME_ELEMENT_KEYS.filter((key) => key !== "row").flatMap((key) => {
      const group = elementTypography(settings, key);
      return group ? [[key, group]] : [];
    }),
  );
  const ease = settings.hover?.ease;
  return {
    $description: `${name}: the theme's tokens, from Kaizena Flow (D976).`,
    color: {
      light: set(settings.light),
      dark: set(settings.dark),
      ...(saved.length > 0 && { saved: Object.fromEntries(saved.map((colour, i) => [tokenName(colour.name, `colour-${i + 1}`), colourToken(colour.color)])) }),
    },
    font: {
      ...(settings.fonts.heading && { heading: { $type: "fontFamily", $value: settings.fonts.heading, $description: "var(--font-heading)" } }),
      ...(settings.fonts.body && { body: { $type: "fontFamily", $value: settings.fonts.body, $description: "var(--font-body)" } }),
      headingWeight: { $type: "fontWeight", $value: HEADING_WEIGHTS[settings.headings.weight], $description: "var(--heading-weight)" },
    },
    radius: {
      button: dimensionToken(BUTTON_RADIUS[settings.buttons.corners], "var(--button-radius)"),
      card: dimensionToken(CARD_RADIUS[settings.corners.cards], "var(--radius-lg)"),
      field: dimensionToken(FIELD_RADIUS[settings.corners.fields], "var(--radius-md)"),
    },
    size: {
      content: dimensionToken(settings.layout.maxWidth ? `${settings.layout.maxWidth}px` : WIDTH[settings.layout.width], "var(--content-width)"),
      screen: {
        md: dimensionToken(`${sizes.md}px`, "Medium starts here"),
        lg: dimensionToken(`${sizes.lg}px`, "Large starts here"),
        xl: dimensionToken(`${sizes.xl}px`, "Extra large starts here"),
      },
      cardPicture: { $type: "number", $value: aspectNumber(ASPECT[settings.productCards.image]), $description: "var(--card-aspect), width over height" },
    },
    motion: {
      hover: {
        duration: { $type: "duration", $value: { value: settings.hover?.duration ?? HOVER_DURATION_DEFAULT, unit: "ms" } },
        ...(ease && { easing: { $type: "cubicBezier", $value: EASE_CURVES[ease] } }),
      },
    },
    ...(Object.keys(typography).length > 0 && { typography }),
  };
}

/** `4 / 3` as 1.3333: a picture's width over its height. */
const aspectNumber = (css: string): number => {
  const [width, height] = css.split("/").map((part) => Number(part.trim()));
  return Math.round((width / height) * 10000) / 10000;
};

/** Letters with no accent to drop, spelled as their Latin letters. */
const LETTERS: Record<string, string> = { æ: "ae", ø: "o", ß: "ss", đ: "d", ł: "l", þ: "th" };

/** A saved colour's name as a token's: letters, digits and hyphens (the format forbids `{`, `}`, `.` and a leading `$`). */
export function tokenName(name: string, fallback: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[æøßđłþ]/g, (letter) => LETTERS[letter])
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || fallback;
}

/** The variables the site sets, as a sheet for another project: `:root` in the theme's set, the other set by the device's or a `data-color-mode`. */
export function tokensCss(settings: ThemeSettings, name: string): string {
  return `/* ${name.replace(/\*\//g, "")}: the theme's variables, from Kaizena Flow (D976). */\n${themeCss(settings, ":root")}\n`;
}

/** A download's file name: the site's name as letters, digits and hyphens, then what it holds. */
export const tokenFile = (name: string, kind: "tokens.json" | "variables.css"): string => `${tokenName(name, "theme")}-${kind}`;
