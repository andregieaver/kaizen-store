"use client";

import { createContext, useContext, useState, useTransition, type ReactNode } from "react";

import { fillWords } from "@/lib/admin-fill";
import type { AdminView } from "@/lib/admin-view";

import { useAdminText } from "./admin-text";

/**
 * Basic and Advanced (D454, `src/lib/admin-view.ts`): the person's choice, held by `AdminViewProvider` in each level's layout (a store's,
 * the platform's and the owner's, D884) so the sidebar, the phone's menu and the pages of cards follow it at once, and kept on their
 * account by `save` without drawing the page again. Outside a provider (the builder's sandbox, a page drawn alone in a test) nothing is
 * hidden and nothing is said about it.
 */
type ViewState = { view: AdminView; setView: (view: AdminView) => void; offered: boolean };

const ViewContext = createContext<ViewState>({ view: "advanced", setView: () => {}, offered: false });

export function AdminViewProvider({ saved, save, children }: { saved: AdminView; save: (view: AdminView) => Promise<void>; children: ReactNode }) {
  const [view, setLocal] = useState<AdminView>(saved);
  // A choice saved elsewhere (Your account) comes back as a new `saved` once the layout is drawn again.
  const [was, setWas] = useState<AdminView>(saved);
  if (saved !== was) {
    setWas(saved);
    setLocal(saved);
  }
  const [, startTransition] = useTransition();
  const setView = (next: AdminView) => {
    if (next === view) return;
    setLocal(next);
    startTransition(async () => {
      try {
        await save(next);
      } catch {
        // Not kept on the account: the choice still holds for this visit.
      }
    });
  };
  return <ViewContext value={{ view, setView, offered: true }}>{children}</ViewContext>;
}

/** The view in force here: `advanced` outside a provider. */
export function useAdminView(): ViewState {
  return useContext(ViewContext);
}

/** The two views' icons (lucide's rows-2 and rows-4 at the sections' stroke), drawn inline, so the markup is kept to what draws it. */
function RowsIcon({ rows }: { rows: 2 | 4 }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round">
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d={rows === 2 ? "M3 12h18" : "M21 7.5H3M21 12H3M21 16.5H3"} />
    </svg>
  );
}

/**
 * The switch between the two views: both named, the one in force marked, so what it does is read rather than guessed. `plain` leaves the
 * icons out, for the account menu's row, where its names are all there is room for.
 */
export function AdminViewToggle({ plain = false }: { plain?: boolean }) {
  const { view, setView, offered } = useAdminView();
  const w = useAdminText("shell").view;
  if (!offered) return null;
  const option = (value: AdminView, rows: 2 | 4, label: string) => (
    <button
      type="button"
      aria-pressed={view === value}
      onClick={() => setView(value)}
      className="flex min-h-9 items-center gap-1.5 rounded-pill px-3 text-sm text-ink-2 hover:text-ink aria-pressed:bg-inverse aria-pressed:text-inverse-ink"
    >
      {!plain && <RowsIcon rows={rows} />}
      {label}
    </button>
  );
  return (
    <div role="group" aria-label={w.label} className="flex shrink-0 items-center gap-0.5 self-start rounded-pill border border-edge p-0.5">
      {option("basic", 2, w.basic)}
      {option("advanced", 4, w.advanced)}
    </div>
  );
}

/**
 * The switch as a row of the account menu (D938): the one place it is in on every page, at every level and on a phone (Your account
 * has it too, with what the two views are). Not drawn outside a provider (the hosts' area), as the switch itself.
 */
export function AdminViewRow() {
  const { offered } = useAdminView();
  const w = useAdminText("shell").view;
  if (!offered) return null;
  return (
    <div className="flex min-h-10 items-center justify-between gap-2 rounded-md px-3 text-sm">
      <span>{w.row}</span>
      <AdminViewToggle plain />
    </div>
  );
}

/**
 * What Basic says while it is in force (D454), once and in one line (D938): how many pages it leaves out here, which is also the press
 * that shows them. At a sidebar's foot and under a page of cards that follows the view; nothing in Advanced, or outside a provider.
 */
export function BasicViewHint({ hidden }: { hidden: number }) {
  const { view, setView, offered } = useAdminView();
  const w = useAdminText("shell").view;
  if (!offered || view !== "basic") return null;
  return (
    <button
      type="button"
      onClick={() => setView("advanced")}
      title={w.showAdvanced}
      className="flex min-h-10 items-center gap-2 self-start rounded-pill px-3 text-left text-caption text-ink-2 hover:bg-sunken hover:text-ink"
    >
      <RowsIcon rows={4} />
      {fillWords(w.more, { count: hidden })}
    </button>
  );
}
