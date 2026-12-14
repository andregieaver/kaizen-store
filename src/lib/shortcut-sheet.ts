/**
 * The admin's keyboard shortcuts in one list (PSI UX-07): what `?` shows. The keys are the ones the admin already binds (the AI manager's
 * launcher, the page builder, the message boxes); a new shortcut is added here so the list stays true. Pure.
 */

export type ShortcutGroup = "everywhere" | "builder" | "writing";
export type ShortcutAction = "finder" | "assistant" | "sheet" | "save" | "undo" | "redo" | "find" | "sizes" | "measure" | "distances" | "nudge" | "place" | "choose" | "copy" | "cut" | "paste" | "duplicate" | "remove" | "outer" | "send";

/** `mod` is Cmd on a Mac and Ctrl elsewhere. */
export const SHORTCUTS: readonly { group: ShortcutGroup; action: ShortcutAction; keys: readonly string[] }[] = [
  { group: "everywhere", action: "finder", keys: ["mod", "K"] },
  { group: "everywhere", action: "assistant", keys: ["mod", "J"] },
  { group: "everywhere", action: "sheet", keys: ["?"] },
  { group: "builder", action: "save", keys: ["mod", "S"] },
  { group: "builder", action: "undo", keys: ["mod", "Z"] },
  { group: "builder", action: "redo", keys: ["mod", "Shift", "Z"] },
  { group: "builder", action: "find", keys: ["mod", "Shift", "H"] },
  { group: "builder", action: "sizes", keys: ["mod", "Shift", "R"] },
  // The precision tools (D977): on a part that has the focus, but Measure and Alt.
  { group: "builder", action: "measure", keys: ["Shift", "R"] },
  { group: "builder", action: "distances", keys: ["Alt"] },
  { group: "builder", action: "nudge", keys: ["←↑→↓"] },
  { group: "builder", action: "place", keys: ["mod", "←↑→↓"] },
  { group: "builder", action: "choose", keys: ["Shift", "Space"] },
  // The clipboard (D980), on the part that has the focus.
  { group: "builder", action: "copy", keys: ["mod", "C"] },
  { group: "builder", action: "cut", keys: ["mod", "X"] },
  { group: "builder", action: "paste", keys: ["mod", "V"] },
  { group: "builder", action: "duplicate", keys: ["mod", "D"] },
  { group: "builder", action: "remove", keys: ["Delete"] },
  { group: "builder", action: "outer", keys: ["Esc"] },
  { group: "writing", action: "send", keys: ["mod", "Enter"] },
];

/** A key as it is shown: Cmd's and Shift's signs on a Mac, their names elsewhere. */
export const keyLabel = (key: string, mac: boolean): string =>
  key === "mod" ? (mac ? "⌘" : "Ctrl") : key === "Shift" ? (mac ? "⇧" : "Shift") : key === "Enter" ? (mac ? "↩" : "Enter") : key === "Alt" ? (mac ? "⌥" : "Alt") : key;

/** Whether a key press asks for the list, in its own module so the listener does not bring the list with it. */
export { opensShortcutSheet } from "./shortcut-key";
