"use client";

import { AdminLink } from "./ui/link";
import { usePathname } from "next/navigation";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";

import { fillWords } from "@/lib/admin-fill";
import { switchHref } from "@/lib/store-switch";
import { useAdminText } from "./admin-text";
import { useReadyMark } from "./ready-mark";

/**
 * The two menus every admin header has (D107): the level switcher on the
 * left, which reaches every place the person may go, and the account menu on
 * the right. Both close on Escape, on a click outside, and when a link in
 * them is followed (the address changes).
 */

/** A menu that is open for one address only: leaving it closes it, without an effect to do so. */
function useMenu() {
  const pathname = usePathname();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpenAt(null);
      button.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpenAt(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);
  return { open, toggle: () => setOpenAt(open ? null : pathname), box, button };
}

export type SwitcherStore = { slug: string; name: string; role: "owner" | "admin"; suspended?: boolean };

const item = "flex min-h-10 items-center gap-2 rounded-md px-3 text-sm hover:bg-sunken aria-[current=page]:bg-sunken aria-[current=page]:font-medium";

/**
 * *Install the app* (D920): fetched when the account menu opens, with its words, so the menu on every admin page carries only this line.
 * It draws nothing where there is nothing to install (installed on the device, or a browser that cannot).
 */
const InstallMenuItem = lazy(() => import("./install-app").then((m) => ({ default: m.InstallMenuItem })));
const heading = "px-3 pb-1 pt-1 text-eyebrow text-muted uppercase";
/** The links of a section sit a step in from its heading, with a rule down their side. */
const indented = "ml-3 flex flex-col gap-0.5 border-l border-line pl-1";

/** A section of the level switcher: a divider above (but the first), a heading, and its links. */
function Section({ id, title, first, children }: { id: string; title: string; first?: boolean; children: ReactNode }) {
  return (
    <div role="group" aria-labelledby={id} className={first ? "" : "mt-1 border-t border-line pt-2"}>
      <p id={id} className={heading}>
        {title}
      </p>
      <div className={indented}>{children}</div>
    </div>
  );
}

/** Marks the place you are in, beside the link's text. */
function Here({ on }: { on: boolean }) {
  return on ? (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="ml-auto size-4 shrink-0 text-ink" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M5 12l5 5 9-10" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : null;
}

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M7 10l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Where you are, and a way to any other level: the control center (owners),
 * each store, the platform (Kaizen's team), and the account. The current
 * level and store are marked. From a store's page, another store opens on the
 * same page when it has it for the person, else on its Home (`switchHref()`, D873).
 */
export function AdminSwitcher({
  level,
  label,
  stores,
  workspaces = [],
  currentSlug,
  owner,
  accountOwner = owner,
  platform,
}: {
  level: "platform" | "control" | "store" | "hosting";
  /** The current place's name: the store's, or the level's. */
  label: string;
  stores: SwitcherStore[];
  /** The workspaces the person works in (D748 E7), by their business's name: never among the stores. */
  workspaces?: { slug: string; name: string }[];
  currentSlug?: string;
  /** Whether the person owns a store, so has a control center. */
  owner: boolean;
  /** Whether the person owns a store or a workspace, so the account's billing is theirs. */
  accountOwner?: boolean;
  /** Kaizen's team: requests waiting. Null for everyone else. */
  platform: { waiting: number } | null;
}) {
  const { open, toggle, box, button } = useMenu();
  useReadyMark("switcher");
  const pathname = usePathname();
  const w = useAdminText("shell").switcher;
  const shown = stores.slice(0, 12);
  // Another store keeps the page you are on where it can (D873); the store you are in is a way back to its own Home.
  const storeHref = (slug: string) => switchHref(pathname, level === "store" ? currentSlug : undefined, slug);
  return (
    <div ref={box} className="relative min-w-0">
      <button
        ref={button}
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex min-h-10 max-w-full items-center gap-2 rounded-pill px-2 hover:bg-sunken"
      >
        <span className="hidden font-medium sm:inline">Kaizena Flow</span>
        <span aria-hidden="true" className="hidden text-muted sm:inline">
          /
        </span>
        <span className="truncate font-medium">{label}</span>
        <Chevron />
      </button>
      {open && (
        <div role="menu" aria-label={w.goTo} className="absolute left-0 top-full z-50 mt-1 flex max-h-[80dvh] w-72 max-w-[calc(100vw-2rem)] flex-col gap-2 overflow-y-auto rounded-panel border border-line bg-card p-2 shadow-xl">
          {owner && (
            <AdminLink role="menuitem" href="/admin" aria-current={level === "control" ? "page" : undefined} className={`${item} font-medium`}>
              {w.controlCenter}
              <span className="ml-auto text-xs font-normal text-muted">{level === "control" ? "" : w.allYourStoresShort}</span>
              <Here on={level === "control"} />
            </AdminLink>
          )}
          {shown.length > 0 && (
            <Section id="switch-stores" title={w.stores} first={!owner}>
              {shown.map((s) => {
                const here = level === "store" && s.slug === currentSlug;
                return (
                  <AdminLink key={s.slug} role="menuitem" href={storeHref(s.slug)} aria-current={here ? "page" : undefined} className={item}>
                    <span className="truncate">{s.name}</span>
                    {s.suspended && <span className="rounded bg-sunken px-1.5 py-0.5 text-xs text-muted">{w.suspended}</span>}
                    {s.role === "admin" && <span className="ml-auto text-xs text-muted">{w.staff}</span>}
                    {here && !(s.role === "admin") && <Here on />}
                  </AdminLink>
                );
              })}
              {stores.length > shown.length && (
                <AdminLink role="menuitem" href="/admin/stores" className={`${item} text-muted`}>
                  {fillWords(w.allStores, { count: stores.length })}
                </AdminLink>
              )}
              {/* The store's name is changed where it is read (the owner, 18 December 2026): its owner opens Company with the name ready. */}
              {level === "store" && stores.some((s) => s.slug === currentSlug && s.role === "owner") && (
                <AdminLink role="menuitem" href={`/admin/${currentSlug}/settings/company?rename=1#store-name`} className={`${item} text-muted`}>
                  {w.renameStore}
                </AdminLink>
              )}
            </Section>
          )}
          {workspaces.length > 0 && (
            <Section id="switch-business" title={w.business} first={!owner && shown.length === 0}>
              {workspaces.map((s) => {
                const here = level === "store" && s.slug === currentSlug;
                return (
                  <AdminLink key={s.slug} role="menuitem" href={storeHref(s.slug)} aria-current={here ? "page" : undefined} className={item}>
                    <span className="truncate">{s.name}</span>
                    <Here on={here} />
                  </AdminLink>
                );
              })}
            </Section>
          )}
          {platform && (
            <Section id="switch-kaizen" title="Kaizena Flow" first={!owner && shown.length === 0 && workspaces.length === 0}>
              <AdminLink role="menuitem" href="/admin/platform" aria-current={level === "platform" ? "page" : undefined} className={item}>
                {w.platform}
                {platform.waiting > 0 && (
                  <span className="ml-auto rounded-full bg-brand px-1.5 py-0.5 text-xs leading-none text-brand-ink">{fillWords(w.waiting, { count: platform.waiting })}</span>
                )}
                {platform.waiting === 0 && <Here on={level === "platform"} />}
              </AdminLink>
            </Section>
          )}
          <Section id="switch-you" title={w.you} first={!owner && shown.length === 0 && workspaces.length === 0 && !platform}>
            <AdminLink role="menuitem" href="/admin/account" className={item}>
              {w.yourAccount}
            </AdminLink>
            {accountOwner && (
              <>
                <AdminLink role="menuitem" href="/admin/account/billing" className={item}>
                  {w.billing}
                </AdminLink>
                <AdminLink role="menuitem" href="/admin/account/usage" className={item}>
                  {w.aiUsage}
                </AdminLink>
              </>
            )}
          </Section>
        </div>
      )}
    </div>
  );
}

/**
 * The account's menu: who is signed in, their account, the colours, and signing out. The rows come from the server. Its name starts with
 * the initials its picture shows (WCAG 2.5.3, label in name), so a person who speaks to their computer can say what they see.
 *
 * A disclosure, not an ARIA menu: the button says whether its panel, drawn after it, is open (`aria-expanded`) and the panel holds plain
 * links, the colours' and language switches and the sign-out form, reached with Tab. `role="menu"` promised arrow keys it never had, and a
 * menu may hold only menu items, so axe found it critical (aria-required-children, 29 November 2026).
 */
export function AccountMenu({
  avatar,
  initials,
  name,
  email,
  children,
}: {
  avatar: ReactNode;
  /** What the picture shows where there is no photograph. */
  initials: string;
  name: string | null;
  email: string;
  children: ReactNode;
}) {
  const { open, toggle, box, button } = useMenu();
  useReadyMark("account-menu");
  const w = useAdminText("shell").switcher;
  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={fillWords(w.accountMenu, { initials, email })}
        className="flex size-10 items-center justify-center rounded-full hover:bg-sunken"
      >
        {avatar}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-1 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-1 rounded-panel border border-line bg-card p-2 shadow-xl">
          <div className="px-3 py-2">
            {name && <p className="truncate text-sm font-medium">{name}</p>}
            <p className="truncate text-sm text-muted">{email}</p>
          </div>
          <Suspense fallback={null}>
            <InstallMenuItem className={item} />
          </Suspense>
          {children}
        </div>
      )}
    </div>
  );
}

/** A row of the account menu that is a link. */
export function MenuLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <AdminLink href={href} className={item}>
      {children}
    </AdminLink>
  );
}

/** A row of the account menu holding a control (the colours' switch, signing out). */
export function MenuRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-10 items-center justify-between gap-2 rounded-md px-3 text-sm">
      <span>{label}</span>
      {children}
    </div>
  );
}
