"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type Dispatch, type SetStateAction } from "react";
import { createPortal } from "react-dom";

import { adminDate } from "@/lib/admin-date";
import { countWords, fillWords } from "@/lib/admin-fill";
import type { AdminLang } from "@/lib/admin-lang";
import { COMMENT_MAX, GUEST_NAME_MAX, REVIEWER_NAME_KEY, commentsByBlock, openComments, type PageCommentItem } from "@/lib/page-comments";

import { askComments, type CommentSource, type CommentWords } from "./page-comments";
import { EmptyState } from "./ui/empty-state";
import { TextArea, TextInput } from "./ui/field";

/**
 * The comments' panel (D975), loaded when the Comments button is first pressed: a card at the side that leaves the page free to use, with a
 * new comment on top (on the whole page, or on the part pointed at: *Point at a part*, then a press on the page), the open comments and,
 * folded, the resolved ones. While it is open, each part with open comments wears a pin with their count; a pin shows its comments, and a
 * comment's *Show* scrolls to its part. The team resolves, reopens and deletes; a client only writes, under a name kept in their browser.
 */

/** Where the parts are marked: the builder's canvas names them `data-builder-id`, a review page `data-kz-pin`. */
const markOf = (source: CommentSource) => (source.kind === "client" ? "data-kz-pin" : "data-builder-id");

function partElement(mark: string, id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[${mark}="${CSS.escape(id)}"]`);
}

/** What a part is called in the panel: the builder's own name for it, else the start of its words. */
function partName(element: HTMLElement, fallback: string): string {
  const label = element.getAttribute("aria-label")?.trim();
  if (label) return label;
  const text = (element.textContent ?? "").replace(/\s+/g, " ").trim();
  return text ? `“${text.length > 40 ? `${text.slice(0, 40)}…` : text}”` : fallback;
}

function flash(element: HTMLElement) {
  element.scrollIntoView({ block: "center", behavior: "smooth" });
  element.animate?.([{ outline: "3px solid var(--brand, #f59e0b)", outlineOffset: "2px" }, { outline: "3px solid transparent", outlineOffset: "2px" }], {
    duration: 1800,
    easing: "ease-out",
  });
}

export default function CommentsPanel({
  source,
  words,
  items,
  onItems,
  write,
  zone,
  lang,
  onClose,
}: {
  source: CommentSource;
  words: CommentWords;
  /** The store's time zone (Kaizena Flow's for its own pages) and the language a comment's time is written in. */
  zone: string;
  lang: AdminLang;
  items: PageCommentItem[];
  onItems: Dispatch<SetStateAction<PageCommentItem[]>>;
  /** The team member may resolve and delete any comment (`commentAccess().write`). */
  write: boolean;
  onClose: () => void;
}) {
  const id = useId();
  const client = source.kind === "client";
  const mark = markOf(source);
  const [target, setTarget] = useState<{ id: string; name: string } | null>(null);
  const [picking, setPicking] = useState(false);
  const [body, setBody] = useState("");
  // A client's name from their last comment, in their own browser; the card is drawn only after a press, never on the server.
  const [name, setName] = useState(() => (client ? (localStorage.getItem(REVIEWER_NAME_KEY) ?? "") : ""));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [lit, setLit] = useState<string | null>(null);
  const text = useRef<HTMLTextAreaElement>(null);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    text.current?.focus();
  }, []);

  // Pointing at a part: the next press on a marked part names it and does nothing else; Esc stops.
  useEffect(() => {
    if (!picking) return;
    const partOf = (event: Event) => {
      const found = event.target instanceof Element ? event.target.closest<HTMLElement>(`[${mark}]`) : null;
      return found && !card.current?.contains(found) ? found : null;
    };
    const hold = (event: Event) => {
      if (partOf(event)) event.stopPropagation();
    };
    const choose = (event: MouseEvent) => {
      const found = partOf(event);
      if (!found) return;
      event.preventDefault();
      event.stopPropagation();
      setTarget({ id: found.getAttribute(mark)!, name: partName(found, words.part) });
      setPicking(false);
      text.current?.focus();
    };
    const stop = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPicking(false);
    };
    document.addEventListener("pointerdown", hold, true);
    document.addEventListener("click", choose, true);
    document.addEventListener("keydown", stop, true);
    document.documentElement.dataset.commentPicking = "";
    return () => {
      document.removeEventListener("pointerdown", hold, true);
      document.removeEventListener("click", choose, true);
      document.removeEventListener("keydown", stop, true);
      delete document.documentElement.dataset.commentPicking;
    };
  }, [picking, mark, words.part]);

  const send = async () => {
    if (busy || !body.trim()) return;
    setBusy(true);
    setProblem(null);
    const request = client
      ? { op: "add", name, block: target?.id ?? null, body }
      : { method: "POST", block: target?.id ?? null, body };
    const answer = await askComments<{ comment: PageCommentItem }>(source, request, words.failed);
    setBusy(false);
    if (!answer.ok) return setProblem(answer.message);
    if (client) localStorage.setItem(REVIEWER_NAME_KEY, name.trim());
    onItems((was) => [...was, answer.value.comment]);
    setBody("");
    setTarget(null);
  };

  const resolve = async (item: PageCommentItem, resolved: boolean) => {
    const answer = await askComments<{ resolvedAt: string | null }>(source, { method: "PATCH", id: item.id, resolved }, words.failed);
    if (!answer.ok) return setProblem(answer.message);
    onItems((was) => was.map((other) => (other.id === item.id ? { ...other, resolvedAt: answer.value.resolvedAt } : other)));
  };

  const remove = async (item: PageCommentItem) => {
    const answer = await askComments<object>(source, { method: "DELETE", id: item.id }, words.failed);
    if (!answer.ok) return setProblem(answer.message);
    onItems((was) => was.filter((other) => other.id !== item.id));
  };

  const show = (item: PageCommentItem) => {
    const element = item.blockId ? partElement(mark, item.blockId) : null;
    if (element) flash(element);
    else setProblem(words.gone);
  };

  const open = openComments(items);
  const resolved = items.filter((item) => item.resolvedAt !== null);

  const entry = (item: PageCommentItem) => (
    <li
      key={item.id}
      id={`${id}-${item.id}`}
      data-comment=""
      className={`flex flex-col gap-1 rounded-md border p-3 text-sm ${lit === item.id ? "border-brand bg-brand-soft" : "border-line"}`}
    >
      <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted">
        <span className="font-medium text-ink">{item.by ?? words.someone}</span>
        {item.client && !client && <span className="rounded-pill bg-brand-soft px-2 text-brand-text">{words.client}</span>}
        <span>{adminDate(zone, item.createdAt, "dayTime", lang)}</span>
        {item.resolvedAt && <span>· {words.resolved}</span>}
      </p>
      <p className="break-words whitespace-pre-wrap">{item.body}</p>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {item.blockId && (
          <button type="button" onClick={() => show(item)} className="underline underline-offset-2">
            {words.show}
          </button>
        )}
        {!client && write && (
          <button type="button" onClick={() => void resolve(item, item.resolvedAt === null)} className="underline underline-offset-2">
            {item.resolvedAt === null ? words.resolve : words.reopen}
          </button>
        )}
        {!client && (write || item.mine) && (
          <button type="button" onClick={() => void remove(item)} className="text-danger-text underline underline-offset-2">
            {words.delete}
          </button>
        )}
      </div>
    </li>
  );

  // On the page itself, not where the button is: a toolbar with a blurred background (`backdrop-filter`) would hold a fixed card inside
  // its own box. Loaded only in the browser, on the first press.
  return createPortal(
    <>
      {/* While pointing, the builder's resize handles let the press through to the part under them. */}
      <style href="kz-comment-picking" precedence="admin">
        {`html[data-comment-picking] [${mark}]{cursor:crosshair}html[data-comment-picking] [${mark}]:hover{outline:2px solid var(--brand,#f59e0b);outline-offset:2px}html[data-comment-picking] [data-resize-handle]{pointer-events:none}`}
      </style>
      <Pins
        mark={mark}
        items={items}
        label={(count) => countWords(count, words.open)}
        onPin={(first) => {
          setLit(first);
          document.getElementById(`${id}-${first}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }}
      />
      <div
        ref={card}
        role="dialog"
        aria-labelledby={`${id}-title`}
        data-comments-panel=""
        // Its top and width are inline: as classes they were rules of their own in the stylesheet every page loads (D975, e2e/performance.spec.ts).
        style={{ top: "4rem", width: "22rem" }}
        className="fixed right-3 bottom-20 z-50 flex max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-lg border border-line bg-card text-ink shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2">
          <h2 id={`${id}-title`} className="text-body-strong text-ink">
            {words.label}
          </h2>
          <button type="button" onClick={onClose} className="min-h-9 rounded-pill px-3 text-sm underline underline-offset-2">
            {words.close}
          </button>
        </div>
        <div className="flex flex-col gap-4 overflow-y-auto p-4">
          <form
            className="flex flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <p className="text-xs text-muted">{client ? fillWords(words.clientIntro, { store: source.store }) : words.intro}</p>
            {client && (
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">{words.yourName}</span>
                <TextInput value={name} onChange={(event) => setName(event.target.value)} maxLength={GUEST_NAME_MAX} required autoComplete="name" />
              </label>
            )}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <span className="font-medium" data-comment-target="">
                {target ? fillWords(words.onPart, { part: target.name }) : words.onPage}
              </span>
              <button type="button" onClick={() => setPicking((was) => !was)} aria-pressed={picking} className="text-xs underline underline-offset-2">
                {words.pick}
              </button>
              {target && (
                <button type="button" onClick={() => setTarget(null)} className="text-xs underline underline-offset-2">
                  {words.wholePage}
                </button>
              )}
            </div>
            {picking && (
              <p role="status" className="rounded-md bg-warning-soft px-3 py-2 text-xs text-warning-text">
                {words.picking}
              </p>
            )}
            <TextArea
              ref={text}
              full
              value={body}
              onChange={(event) => setBody(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void send();
              }}
              maxLength={COMMENT_MAX}
              rows={3}
              placeholder={words.placeholder}
              aria-label={words.placeholder}
              className="text-sm"
            />
            {problem && (
              <p role="alert" className="text-xs text-danger-text">
                {problem}
              </p>
            )}
            <button
              type="submit"
              disabled={busy || !body.trim() || (client && !name.trim())}
              className="min-h-11 self-start rounded-pill bg-brand px-5 font-medium text-brand-ink disabled:opacity-50"
            >
              {busy ? words.sending : words.send}
            </button>
          </form>
          <section className="flex flex-col gap-2" aria-label={countWords(open.length, words.open)}>
            <h3 className="text-eyebrow text-muted uppercase">{countWords(open.length, words.open)}</h3>
            {open.length === 0 ? <EmptyState compact title={words.none} /> : <ol className="flex flex-col gap-2">{open.map(entry)}</ol>}
          </section>
          {resolved.length > 0 && (
            <details className="flex flex-col gap-2">
              <summary className="cursor-pointer text-eyebrow text-muted uppercase">{countWords(resolved.length, words.resolvedList)}</summary>
              <ol className="mt-2 flex flex-col gap-2">{resolved.map(entry)}</ol>
            </details>
          )}
        </div>
      </div>
    </>,
    document.body,
  );
}

/** A pin on each part with open comments, with their count, kept on the part as the page scrolls and changes. */
function Pins({
  mark,
  items,
  label,
  onPin,
}: {
  mark: string;
  items: PageCommentItem[];
  label: (count: number) => string;
  onPin: (first: string) => void;
}) {
  const byBlock = useMemo(() => commentsByBlock(items), [items]);
  const [places, setPlaces] = useState<{ id: string; top: number; left: number; count: number; first: string }[]>([]);
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next: typeof places = [];
        for (const [blockId, list] of byBlock) {
          const element = partElement(mark, blockId);
          if (!element) continue;
          const box = element.getBoundingClientRect();
          if (box.bottom < 0 || box.top > innerHeight || box.width === 0) continue;
          next.push({ id: blockId, top: Math.max(box.top - 10, 4), left: Math.min(box.right - 14, innerWidth - 32), count: list.length, first: list[0].id });
        }
        setPlaces(next);
      });
    };
    measure();
    const every = setInterval(measure, 800);
    addEventListener("scroll", measure, { capture: true, passive: true });
    addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(every);
      removeEventListener("scroll", measure, { capture: true });
      removeEventListener("resize", measure);
    };
  }, [byBlock, mark]);
  return (
    <>
      {places.map((place) => (
        <button
          key={place.id}
          type="button"
          data-comment-pin={place.id}
          aria-label={label(place.count)}
          onClick={() => onPin(place.first)}
          // The ring's colour is the card's, inline for the same reason as the card's size.
          style={{ top: place.top, left: place.left, "--tw-ring-color": "var(--card)" } as CSSProperties}
          className="fixed z-40 grid size-7 place-items-center rounded-full rounded-bl-none bg-brand text-xs font-medium text-brand-ink shadow-md ring-2"
        >
          {place.count}
        </button>
      ))}
    </>
  );
}
