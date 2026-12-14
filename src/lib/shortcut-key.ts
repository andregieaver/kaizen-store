/**
 * Whether a key press asks for the admin's list of keyboard shortcuts: `?` with no Ctrl, Cmd or Alt, outside anything that takes typing.
 * Alone in its module, as every admin screen's listener reads it (`shortcut-sheet.tsx`) and the list itself (`SHORTCUTS`) is fetched
 * only with the dialog (D977).
 */
export function opensShortcutSheet(event: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean }, typing: boolean): boolean {
  return event.key === "?" && !event.ctrlKey && !event.metaKey && !event.altKey && !typing;
}
