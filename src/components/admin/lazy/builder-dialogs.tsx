"use client";

import { useState, type ComponentType } from "react";

import { drawnInBrowser } from "@/components/lazy/lazy-view";

/**
 * The page editor's dialogs, loaded when first opened (bloat review step 2.30, code review FB8): a route loads every client component its
 * modules import, so the builder carried twelve dialogs in its first scripts that most visits never open. Each is drawn in the browser only
 * (`drawnInBrowser()`, nothing in its place while its chunk is on its way), and drawn at all only from its first opening
 * (`drawnOnceOpened()`); from then it stays mounted, as before, so a dialog that keeps a draft while closed (the AI change's description,
 * find and replace's words) keeps it, and `<dialog>` gives the focus back on close. `warmBuilderDialogs()` fetches every chunk when the
 * builder is idle after its first paint, so a press finds it there. `page-editor.tsx` and `page-builder.tsx` import the dialogs only from
 * here (`admin-bundle.scan.test.ts`).
 *
 * One loader per module, called by its dialogs and by the warm-up alike, rather than `next/dynamic` (14 December 2026): Turbopack gives an
 * `import()` written inside `dynamic()` a loader and chunks of its own, so the warm-up's plain `import()`s fetched ten chunks (39.6 KB) that
 * no press loaded, and each first press fetched its dialog again (find and replace 3.6 KB, versions 8.4 KB). A dialog is never drawn on the
 * server, so there is no script for Next to preload by a `dynamic()`.
 */
const loadDualPageDialogs = () => import("../dual-page-dialogs");
const loadMakeCool = () => import("../make-cool-dialog");
const loadAiChange = () => import("../ai-change-dialog");
const loadFindReplace = () => import("../find-replace-dialog");
const loadPageVersions = () => import("../page-versions-dialog");
const loadSaveTemplate = () => import("../save-template-dialog");
const loadPageIssues = () => import("../page-issues-panel");
const loadTemplatesModal = () => import("../templates-modal");
const loadTemplatesApply = () => import("../templates-apply");
const loadTemplatesPreview = () => import("../templates-preview");
const loadSavedLayout = () => import("../saved-layout-dialog");

function drawnOnceOpened<P extends object>(View: ComponentType<P>, isOpen: (props: P) => boolean) {
  function OnceOpened(props: P) {
    const open = isOpen(props);
    const [opened, setOpened] = useState(open);
    if (open && !opened) setOpened(true);
    return opened || open ? <View {...props} /> : null;
  }
  return OnceOpened;
}

export const DualOpenDialog = drawnOnceOpened(
  drawnInBrowser(() => loadDualPageDialogs().then((m) => m.DualOpenDialog)),
  (props) => props.open,
);
export const DualCreateDialog = drawnOnceOpened(
  drawnInBrowser(() => loadDualPageDialogs().then((m) => m.DualCreateDialog)),
  (props) => props.open,
);
export const MakeCoolDialog = drawnOnceOpened(
  drawnInBrowser(() => loadMakeCool().then((m) => m.MakeCoolDialog)),
  (props) => props.open,
);
export const AiChangeDialog = drawnOnceOpened(
  drawnInBrowser(() => loadAiChange().then((m) => m.AiChangeDialog)),
  (props) => props.open,
);
export const FindReplaceDialog = drawnOnceOpened(
  drawnInBrowser(() => loadFindReplace().then((m) => m.FindReplaceDialog)),
  (props) => props.open,
);
export const PageVersionsDialog = drawnOnceOpened(
  drawnInBrowser(() => loadPageVersions().then((m) => m.PageVersionsDialog)),
  (props) => props.open,
);
export const SaveTemplateDialog = drawnOnceOpened(
  drawnInBrowser(() => loadSaveTemplate().then((m) => m.SaveTemplateDialog)),
  (props) => props.open,
);
/** Drawn only while a publish waits on its issues: open whenever it is drawn. */
export const PublishWithIssuesDialog = drawnInBrowser(() => loadPageIssues().then((m) => m.PublishWithIssuesDialog));
export const TemplatesModal = drawnOnceOpened(
  drawnInBrowser(() => loadTemplatesModal().then((m) => m.TemplatesModal)),
  (props) => props.open,
);
export const ApplyLayoutDialog = drawnOnceOpened(
  drawnInBrowser(() => loadTemplatesApply().then((m) => m.ApplyLayoutDialog)),
  (props) => props.pending !== null,
);
export const TemplatePreviewDialog = drawnOnceOpened(
  drawnInBrowser(() => loadTemplatesPreview().then((m) => m.TemplatePreviewDialog)),
  (props) => props.item !== null,
);
/** Drawn only while a saved page layout is open: open whenever it is drawn. */
export const SavedLayoutDialog = drawnInBrowser(() => loadSavedLayout().then((m) => m.SavedLayoutDialog));

let warmed: Promise<unknown> | null = null;
/**
 * Fetches the dialogs' chunks ahead of a press (once), through the loaders the dialogs use, so a press fetches nothing new; a failed fetch
 * is forgotten so the press itself asks again.
 */
export function warmBuilderDialogs(): void {
  warmed ??= Promise.all([
    loadDualPageDialogs(),
    loadMakeCool(),
    loadAiChange(),
    loadFindReplace(),
    loadPageVersions(),
    loadSaveTemplate(),
    loadPageIssues(),
    loadTemplatesModal(),
    loadTemplatesApply(),
    loadTemplatesPreview(),
    loadSavedLayout(),
  ]).catch(() => {
    warmed = null;
  });
}
