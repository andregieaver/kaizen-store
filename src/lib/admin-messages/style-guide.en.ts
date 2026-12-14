import type { Widen } from "./common.en";

/**
 * The style guide's words (D976), in English: the store's and Kaizena Flow's own site's *Style guide* under Design. Only the server reads
 * them (`SERVER_AREAS`), on those two pages, and hands the download its five strings; Design's own link to the page is `design.styleGuide`.
 */
export const styleGuideEn = {
  title: "Style guide",
  description: "The theme on one page: its colours, fonts, headings, text, buttons and shapes, drawn as the site draws them. Share it with a designer or a developer, or download its tokens.",
  back: "Design",
  platformBack: "Design",
  download: "Download tokens",
  downloadHint: "One file with every colour, font and size, for Figma's token plugins and other design tools.",
  more: "Other formats",
  css: "Download CSS variables",
  cssHint: "The variables the site sets, for another project's stylesheet.",
  colours: "Colours",
  coloursHint: "Each colour, its value and the CSS variable that holds it.",
  sets: { light: "Light colours", dark: "Dark colours" },
  reading: "Reading",
  readingHint: "How well text reads on what it sits on: 4.5:1 is enough for text (AA), 7:1 reads well for everyone (AAA).",
  levels: { AAA: "AAA", AA: "AA", large: "Large text only", low: "Hard to read" },
  sample: "Text reads like this",
  /** A type sample: the font's letters in both cases, and a pair's shorter one. */
  letters: "Aa Bb Cc",
  pair: "Aa",
  saved: "Saved colours",
  gradients: "Saved gradients",
  type: "Type",
  typeHint: "Every heading, text, list and button with the theme's settings, at this screen size. The values beside them are what the browser draws.",
  fonts: { heading: "Headings", body: "Text", device: "The device's own font" },
  measuring: "…",
  specimen: {
    heading: "A heading for this level",
    paragraph: "Text reads like this: a calm line with room to breathe, long enough to wrap and show its line height across the width of a column.",
    list: ["A first point", "A second point", "A third point"],
    filled: "Shop now",
    outline: "Learn more",
    text: "Read on",
  },
  names: { h1: "Heading 1", h2: "Heading 2", h3: "Heading 3", h4: "Heading 4", h5: "Heading 5", h6: "Heading 6", p: "Text", list: "List", button: "Buttons" },
  shapes: "Shapes and sizes",
  buttonCorners: "Button corners",
  cardCorners: "Card corners",
  fieldCorners: "Field corners",
  field: "A field",
  contentWidth: "Content width",
  cardPicture: "Product pictures",
  screens: "Screen sizes",
  screenNames: { md: "Medium from {px}", lg: "Large from {px}", xl: "Extra large from {px}" },
  hover: "Hover",
  hoverHint: "How long a hover change takes, and its easing. Point at the square.",
  hoverDefault: "{ms} ms, the browser's easing",
  hoverSet: "{ms} ms, {ease}",
};

export type StyleGuideMessages = Widen<typeof styleGuideEn>;
