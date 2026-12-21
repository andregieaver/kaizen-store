"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, useSyncExternalStore } from "react";

import { handedOffPath, hasSessionCookie } from "@/lib/admin-return";
import { EDIT_HASH, editAim, editPassActive, forgetEditPass, grantUrl, rememberEditPass } from "@/lib/edit-link";

import { onStaff, STAFF_EVENT } from "./back-to-admin";
import { StaffDock, useStaffDockItems, type StaffDockItem } from "./staff-dock";

// The editor for the page's words is fetched only when the person turns the mode on (D192): visitors never load it.
const SiteTextEditor = dynamic(() => import("./inline-edit/site-editor"), { ssr: false });
// So is the CSS panel (D306).
const SiteCssEditor = dynamic(() => import("./inline-edit/site-css-editor"), { ssr: false });

/** The buttons' words: the editor's admin language once `/api/platform/editor` answers (`website.liveEdit`), English until then. */
type EditWords = { lang: string; editText: string; doneEditing: string; customCss: string; editPage: string };
const ENGLISH: EditWords = { lang: "en", editText: "Edit text", doneEditing: "Done editing", customCss: "Custom CSS", editPage: "Edit page" };


/**
 * "Edit page" for those who may edit the page they are looking at: platform
 * admins on Kaizen's pages (D42), the store's own people on its pages
 * (D54). Visitors never see it: it is worked out in the browser, asking the
 * server only when a session cookie is there, so the page stays cached for all.
 * On a store's own domain, where the admin's session is out of reach (P7),
 * staff who came from the admin see it, and the admin asks them to sign in.
 * Beside it, "Edit text" (D192) for the signed-in who may change the website:
 * headings and texts of the page's own are pressed and typed in where they stand.
 * On a store's own domain it starts with a short visit to the admin, which gives
 * this browser a pass for half an hour (D193); the page then opens in editing.
 * And "Custom CSS" (D306): the page's own CSS and the site's, typed in a panel and shown on the page as they are typed.
 * On phones the worded buttons give way to icons behind one pencil at the bottom left (`StaffDock`), beside *Back to admin*.
 */
export function PageEditLink({
  pageId,
  store,
  article = false,
  adminOrigin = "",
  textEditable = true,
}: {
  pageId: string;
  store?: string;
  /** An article in the blog (D57), edited under Blog. */
  article?: boolean;
  /** Where the admin is: empty on Kaizen's own host. */
  adminOrigin?: string;
  /** Whether the page is shown in the language it is written in: a translation is edited in the page builder's Translate view. */
  textEditable?: boolean;
}) {
  const [member, setMember] = useState(false);
  const [words, setWords] = useState<EditWords>(ENGLISH);
  // Back from the admin with a pass (D193), the page opens in editing; the mark is taken out of the address below. Not when the pass was
  // asked for something else (D1067: a showroom's look, from inside its room), which opens by itself.
  const [editing, setEditing] = useState(() => typeof window !== "undefined" && window.location.hash === EDIT_HASH && editAim() === null);
  const [notice, setNotice] = useState<string | null>(null);
  const [css, setCss] = useState(false);
  const handedOver = useSyncExternalStore(onStaff, () => Boolean(store && adminOrigin && handedOffPath(store)), () => false);
  // This browser was given a pass for the store's own domain (D193): the note of it, the pass itself being a cookie the page cannot read.
  const hasPass = useSyncExternalStore(onStaff, () => Boolean(store && editPassActive(store)), () => false);
  const editor = member || handedOver;
  useEffect(() => {
    // Back from the admin with a pass: keep the note and take the mark out of the address.
    if (store && window.location.hash === EDIT_HASH) {
      rememberEditPass(store);
      // With no state of our own, so the router follows the new address: it would otherwise put the mark back at the next refresh.
      history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
      window.dispatchEvent(new Event(STAFF_EVENT));
    }
    const bySession = hasSessionCookie(document.cookie);
    const byPass = Boolean(store && editPassActive(store));
    if (!bySession && !byPass) return;
    const controller = new AbortController();
    const query = store ? `?store=${encodeURIComponent(store)}` : "";
    fetch(`/api/platform/editor${query}`, { signal: controller.signal, cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { editor?: boolean; words?: Partial<EditWords> } | null) => {
        setMember(Boolean(body?.editor));
        if (body?.words) setWords({ ...ENGLISH, ...body.words });
        // A pass that is no longer one (ended, or the access with it): the note goes, and the button can start another.
        if (!body?.editor && !bySession && store) {
          forgetEditPass(store);
          window.dispatchEvent(new Event(STAFF_EVENT));
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [store]);
  // What was done says so for a moment.
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  // Whoever the admin or its pass vouches for can type in the page; staff handed over from the admin of another host ask it for a pass.
  const mayEditText = member && textEditable;
  const mayStartPass = textEditable && !member && !hasPass && handedOver && Boolean(store) && Boolean(adminOrigin);
  const editHref = `${adminOrigin}/admin/${store ?? "platform"}/${article ? "articles" : "pages"}/${pageId}`;
  const startPass = () => window.location.assign(grantUrl(adminOrigin, store!, `${window.location.pathname}${window.location.search}`));
  const done = () => {
    setEditing(false);
    // On a store's own domain the pass ends here, so a shared computer is not left with it.
    if (store && !hasSessionCookie(document.cookie) && editPassActive(store)) {
      forgetEditPass(store);
      setMember(false);
      window.dispatchEvent(new Event(STAFF_EVENT));
      void fetch("/api/platform/editor/leave", { method: "POST", cache: "no-store" }).catch(() => {});
    }
  };
  // The same tools as icons, for the pencil on phones (`StaffDock`); *Back to admin* comes first, from the layout.
  const dock: StaffDockItem[] = !editor
    ? []
    : [
        ...(mayEditText
          ? [{ key: "text", label: editing ? words.doneEditing : words.editText, icon: editing ? "check" : "text", order: 1, lang: words.lang, pressed: editing, onSelect: () => (editing ? done() : setEditing(true)) } satisfies StaffDockItem]
          : []),
        ...(mayStartPass ? [{ key: "text", label: words.editText, icon: "text", order: 1, lang: words.lang, onSelect: startPass } satisfies StaffDockItem] : []),
        ...(member ? [{ key: "css", label: words.customCss, icon: "code", order: 2, lang: words.lang, pressed: css, onSelect: () => setCss((open) => !open) } satisfies StaffDockItem] : []),
        { key: "page", label: words.editPage, icon: "layout", order: 3, lang: words.lang, href: editHref },
      ];
  useStaffDockItems("page-edit-link", dock);
  if (!editor) return null;
  return (
    <>
      <div
        lang={words.lang}
        // Staff's tools, not the page's content (the theme switch e2e leaves them out).
        data-staff-tools=""
        className={`fixed z-50 flex flex-col gap-2 max-md:hidden print:hidden ${
          // In a store, beside "Back to admin" and above the phone bar.
          store ? "right-4 bottom-20 items-end md:bottom-4" : "bottom-20 left-4 items-start md:bottom-4"
        }`}
      >
        <div className="flex items-center gap-2">
          {mayEditText && (
            <button
              type="button"
              aria-pressed={editing}
              onClick={() => (editing ? done() : setEditing(true))}
              className={`rounded-full border-2 border-foreground px-4 py-2 text-sm font-medium shadow-lg ${editing ? "bg-background text-foreground" : "bg-background/90 text-foreground"}`}
            >
              {editing ? words.doneEditing : words.editText}
            </button>
          )}
          {member && (
            <button
              type="button"
              aria-pressed={css}
              aria-haspopup="dialog"
              onClick={() => setCss((open) => !open)}
              className={`rounded-full border-2 border-foreground px-4 py-2 font-mono text-sm font-medium shadow-lg ${css ? "bg-foreground text-background" : "bg-background/90 text-foreground"}`}
            >
              <span aria-hidden>{"{ } "}</span>
              <span className="font-sans">{words.customCss}</span>
            </button>
          )}
          {mayStartPass && (
            <button
              type="button"
              onClick={startPass}
              className="rounded-full border-2 border-foreground bg-background/90 px-4 py-2 text-sm font-medium text-foreground shadow-lg"
            >
              {words.editText}
            </button>
          )}
          <a
            href={editHref}
            className="rounded-full bg-foreground px-4 py-2.5 text-sm font-medium text-background shadow-lg"
          >
            {words.editPage}
          </a>
        </div>
      </div>
      {/* What was done, on every screen: above the tools on wider ones, above the pencil on phones. */}
      {notice && (
        <p
          role="status"
          lang={words.lang}
          className={`fixed z-50 max-w-72 rounded-md bg-foreground px-3 py-2 text-sm text-background shadow-lg print:hidden max-md:bottom-[calc(9.5rem+env(safe-area-inset-bottom))] max-md:left-4 ${
            store ? "md:right-4 md:bottom-16" : "md:bottom-16 md:left-4"
          }`}
        >
          {notice}
        </p>
      )}
      <StaffDock />
      {editing && mayEditText && <SiteTextEditor pageId={pageId} store={store} onNotice={setNotice} />}
      {css && member && <SiteCssEditor pageId={pageId} store={store} onClose={() => setCss(false)} onNotice={setNotice} />}
    </>
  );
}
