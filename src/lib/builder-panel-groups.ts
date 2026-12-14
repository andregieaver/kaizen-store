import type { BlocksMessages } from "./admin-messages/blocks.en";
import type { BuilderMessages } from "./admin-messages/builder.en";

/**
 * The groups of the builder's words that only its settings panel reads (the `Dialogs` part of `page-builder.tsx` and what it draws: each
 * component's fields, a saved part's and a saved layout's dialogs). They are the areas `builderPanel` and `blocksPanel`, handed when the panel
 * first opens (`LaterWords`, `later-words.tsx`), not with the page; `builder` and `blocks` are the rest, which the canvas, the sidebars and
 * the Theme tab read as the page is drawn. A group the canvas reads stays out of these lists: a part outside the panel that reads one of
 * these groups through `builder` or `blocks` does not compile. The sidebar's Layers and Theme tabs, fetched when first opened (D978), are
 * drawn inside `LaterWords` too, so the groups only they read are here.
 */
export const BUILDER_PANEL_GROUPS = [
  "productPart",
  "quotePart",
  "savedLayout",
  "link",
  "layoutChoice",
  "gridRow",
  "pictureSizes",
  "global",
  "advanced",
  "button",
  "inlineHint",
  // The lock field of the page's *Who may read it* card (D974, D979): drawn with these words when they come (`page-editor.tsx`).
  "lock",
  // The checker's findings (wave 1, 1e): the Checks tab and the dialog before publishing with issues, drawn when these words come.
  "issues",
  // The sidebar's Layers (D978) and the Theme tab's elements, drawn only once their tab is opened.
  "layers",
  "elements",
  // The clipboard's words (D980): read by the canvas's keys (drawn inside LaterWords) and the settings panel's menu.
  "clip",
  // A locked layout (D986): the page settings' switch (`page-editor.tsx`), the note in place of the sidebar and the bar over the canvas,
  // each drawn inside LaterWords.
  "layoutLock",
  // Editing together (D987): the bar over the canvas naming the others on the page and a newer version, drawn inside LaterWords.
  "coEdit",
  // Edit together (D982): the chosen parts' bar on the canvas and the banner of the first's settings.
  "together",
  // Snapping (D983): the move handle's hint on the canvas, read by the precision tools inside LaterWords.
  "snap",
  // The spacing scale's steps (D984): drawn in the settings panel's spacing and a row's gap, and in the Theme tab's spacing.
  "spaceScale",
] as const satisfies readonly (keyof BuilderMessages)[];

export const BLOCKS_PANEL_GROUPS = [
  "custom",
  "table",
  "appPreview",
  "gallery",
  "brands",
  "carousel",
  "video",
  "panels",
  "testimonials",
  "faq",
  "cards",
  "beforeAfter",
  "menuHover",
  "scrollPath",
  // The scroll scrubber's words (D985), drawn under the Motion tab's sample.
  "scrub",
  "instagram",
  "timeline",
  "imageSize",
  "iconList",
  "html",
  "social",
  "titles",
  "columns",
  "link",
  "stats",
  "ticker",
  "story",
  "spots",
  "spin",
  "dual",
  "countdown",
  "unlock",
  "items",
  "button",
  "units",
  "separator",
  "font",
  "common",
  "icons",
] as const satisfies readonly (keyof BlocksMessages)[];

export type BuilderPanelGroup = (typeof BUILDER_PANEL_GROUPS)[number];
export type BlocksPanelGroup = (typeof BLOCKS_PANEL_GROUPS)[number];
