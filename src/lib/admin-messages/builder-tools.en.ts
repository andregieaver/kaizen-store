/**
 * The page builder's newer tools (D978 to D987: layers, edit together, snapping, the spacing scale, a locked layout, editing together), in a file of their own
 * so the builder's catalogue stays under the source-size ratchet. `builder.en.ts` spreads them, so BUILDER_WORDS still holds every group.
 */
export const builderToolsEn = {
  /** A locked layout (D986): the page settings' switch, the note in place of the sidebar and the bar over the canvas. */
  layoutLock: {
    title: "Lock the layout",
    hint: "Others who edit this page change only its words, pictures and links. You can still change everything.",
    note: "Words and pictures only",
    how: "This page's layout is locked. Press a text on the page to type over it, or a part to change its words, picture or link.",
    whoChanges: "Its layout is changed by someone who may change the site's settings.",
    change: "Change the layout",
    changeHint: "Every tool, for this visit. The page stays locked for the others.",
    open: "You have every tool. The layout stays locked for the others.",
    back: "Back to words and pictures",
  },
  /** Edit together (D982): several chosen parts of one kind edited as one from the first's settings. */
  together: {
    button: "Edit together",
    hint: "Choose two or more parts of one kind, such as three headings, to edit them together.",
    on: "Editing {n} parts together: each change here is made to all of them. Their words, pictures and links stay their own.",
    stop: "Edit only this one",
  },
  /** The spacing scale (D984): XS to XXL for the space inside a part, above and below it, and between a row's columns. */
  spaceScale: {
    none: "None",
    inside: "Space inside",
    outside: "Above and below",
    gap: "Space between columns, by step",
    pixels: "{n} px",
  },
  /** Snapping (D983): a part dragged by its move handle on the canvas, with Measure on. */
  snap: {
    move: "Drag to move it. It snaps to the edges and middles of the parts around it: hold Alt to place it freely, Shift to keep it straight, Esc to put it back.",
  },
  /** Layers (D978): the page as a tree in the sidebar, to find, move, name and hide its parts. */
  layers: {
    intro: "Every part of the page. Choose one to find it, drag it to move it, double-click its name to rename it.",
    tree: "The page's parts",
    column: "Column {n}",
    hide: "Hide {what} from visitors",
    show: "Show {what} to visitors",
    hidden: "Hidden from visitors",
    some: "Shown to some visitors or at some screen sizes: see its Visibility",
    rename: "Name for {what}",
    moved: "Moved {what}.",
    empty: "No parts yet. Add a row from Building blocks.",
    keys: "Arrow keys go through the parts, Enter opens one's settings, F2 renames it, Ctrl or ⌘ + ↑ or ↓ moves it one place.",
  },
  /** Editing a page together (D987, live D989): who else has the page open, who edits it live and what, and a newer version saved since it was read. */
  coEdit: {
    here: "Also on this page: {names}",
    someone: "Someone",
    newer: "{name} saved this page after you opened it.",
    newerMine: "You saved this page in another window after this one opened it.",
    load: "Load the newer version",
    saveOver: "Save mine over it",
    saveOverHint: "The newer version stays in Versions.",
    live: "Editing with you: {names}",
    editing: "{name} is editing this",
    elsewhere: "You, in another window",
  },
};
