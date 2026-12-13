"use client";

import { lazy, Suspense, useEffect, useState } from "react";

import { fillWords } from "@/lib/admin-fill";
import type { AdminLang } from "@/lib/admin-lang";
import type { BuilderMessages } from "@/lib/admin-messages/builder.en";
import { openComments, type PageCommentItem } from "@/lib/page-comments";

/**
 * Comments on a page (D975): the button that opens them, in the page builder's bar for the team and in a preview link's banner for a
 * client. It reads the comments once it is shown, so its label can say how many are open, and loads the panel only when pressed. The
 * team's go to `/api/page-comments` for a store's page (`store` its slug) or Kaizena Flow's own (`store` null); a client's to
 * `/api/page-comments/review` with the link's token, which sees only that link's comments.
 */

export type CommentWords = BuilderMessages["comments"];

/** Whose comments these are and how they are reached. */
export type CommentSource = { kind: "team"; store: string | null; page: string } | { kind: "client"; token: string; store: string };

/** What a request to the comments' route answered: the body on success, else the words to show. */
export type CommentAnswer<T> = { ok: true; value: T } | { ok: false; message: string };

/** One request to the comments' route; `failed` is the words for a network failure or an answer that is not the route's. */
export async function askComments<T>(source: CommentSource, request: Record<string, unknown>, failed: string): Promise<CommentAnswer<T>> {
  try {
    const response =
      source.kind === "client"
        ? await fetch("/api/page-comments/review", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...request, token: source.token }),
          })
        : request.method === "GET"
          ? await fetch(`/api/page-comments?${new URLSearchParams({ store: source.store ?? "", page: source.page })}`)
          : await fetch("/api/page-comments", {
              method: String(request.method),
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ...request, method: undefined, store: source.store, page: source.page }),
            });
    const body = (await response.json().catch(() => null)) as (T & { ok?: boolean; message?: string }) | null;
    if (!body) return { ok: false, message: failed };
    return response.ok && body.ok ? { ok: true, value: body } : { ok: false, message: body.message ?? failed };
  } catch {
    return { ok: false, message: failed };
  }
}

const CommentsPanel = lazy(() => import("./page-comments-panel"));

export function CommentsButton({
  source,
  words,
  zone,
  lang,
  className,
}: {
  source: CommentSource;
  words: CommentWords;
  /** The time zone a comment's time is written in (the store's), and the language. */
  zone: string;
  lang: AdminLang;
  className?: string;
}) {
  const [items, setItems] = useState<PageCommentItem[]>([]);
  const [write, setWrite] = useState(false);
  const [open, setOpen] = useState(false);
  const key = source.kind === "client" ? source.token : `${source.store ?? ""}/${source.page}`;
  useEffect(() => {
    let live = true;
    askComments<{ comments: PageCommentItem[]; write?: boolean }>(source, source.kind === "client" ? { op: "list" } : { method: "GET" }, words.failed).then(
      (answer) => {
        if (!live || !answer.ok) return;
        setItems(answer.value.comments);
        setWrite(answer.value.write === true);
      },
    );
    return () => {
      live = false;
    };
    // `key` names the source: a new page or link reads its own comments.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, words.failed]);
  const count = openComments(items).length;
  return (
    <>
      <button
        type="button"
        data-comments-button=""
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        className={className ?? "min-h-11 rounded-pill border border-edge px-4 font-medium"}
      >
        {count > 0 ? fillWords(words.count, { count }) : words.label}
      </button>
      {open && (
        <Suspense fallback={null}>
          <CommentsPanel source={source} words={words} items={items} onItems={setItems} write={write} zone={zone} lang={lang} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
