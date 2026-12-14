"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";

import type { PageContent } from "@/lib/page-content";
import { isLiveTopic, type PageLive } from "@/lib/page-presence";
import type { EditablePage } from "@/server/pages";

import type { LiveSession } from "./page-live-session";

/** Someone else editing the page live: their window (`session`), account, name and colour, and the part they have open since when. */
export type LivePeer = { session: string; account: string; name: string | null; colour: string; part: string | null; since: number; seen: number };

/** What the canvas draws and does (D989): the others, the parts they hold, and where to say which part this editor has open. */
export type LiveCanvas = { peers: readonly LivePeer[]; taken: ReadonlyMap<string, LivePeer>; onFocus: (part: string | null) => void };

type LiveWords = { liveHeldBack: string; liveSaved: string; liveTaken: string; liveSomeone: string };

/** The editor as a live session reads it at the moment it needs it (`page-live-session.ts`). */
export type LiveHost = {
  me: PageLive["me"] | null;
  content: PageContent;
  saved: EditablePage | null;
  setSaved: Dispatch<SetStateAction<EditablePage | null>>;
  setContent: Dispatch<SetStateAction<PageContent>>;
  setDirty: (dirty: boolean) => void;
  say: (text: string) => void;
  words: LiveWords;
};

/**
 * Editing a page together, live (D989, `docs/rules/admin/website.md`). While someone else has the page open (the beat says so, D987),
 * or someone is still there, a live session joins the page's channel (`live.topic`, handed to who may change the page): one shared
 * draft with every editor there, the others' open parts held for them (`page-live-session.ts`, loaded only then). Without the realtime
 * settings, or the channel, nothing happens: the beat and the save's check go on as before.
 */
export function useLivePage({
  live,
  others,
  saved,
  setSaved,
  content,
  setContent,
  setDirty,
  say,
  words,
}: {
  /** The page's channel from the beat; null where the page is not edited live (a template, a dual page). */
  live: PageLive | null;
  /** How many others the beat says have the page open. */
  others: number;
  saved: EditablePage | null;
  setSaved: Dispatch<SetStateAction<EditablePage | null>>;
  content: PageContent;
  setContent: Dispatch<SetStateAction<PageContent>>;
  setDirty: (dirty: boolean) => void;
  say: (text: string) => void;
  /** The editor's own words (`builder.editor`): what is said in its bar. */
  words: LiveWords;
}) {
  const [canvas, setCanvas] = useState<LiveCanvas | null>(null);
  const session = useRef<LiveSession | null>(null);
  const host = useRef<LiveHost>({ me: null, content, saved, setSaved, setContent, setDirty, say, words });
  useEffect(() => {
    host.current = { me: live?.me ?? null, content, saved, setSaved, setContent, setDirty, say, words };
  });

  // Joined while someone else is on the page, or still here.
  const topic = live && isLiveTopic(live.topic) && (others > 0 || (canvas?.peers.length ?? 0) > 0) ? live.topic : null;
  useEffect(() => {
    if (!topic) return;
    let stopped = false;
    let made: LiveSession | null = null;
    import("./page-live-session").then(
      (loaded) => {
        if (stopped) return;
        made = new loaded.LiveSession(topic, () => host.current, setCanvas);
        session.current = made;
      },
      () => undefined,
    );
    return () => {
      stopped = true;
      made?.stop();
      session.current = null;
      setCanvas(null);
    };
  }, [topic]);

  useEffect(() => {
    session.current?.seen(content);
  }, [content]);

  return {
    canvas,
    /** Undo and redo (D305) with others on the page: only this editor's own changes go back. */
    rebase: (target: PageContent): PageContent => session.current?.rebase(target) ?? target,
    /** Tells the others this editor saved (`content` as sent): their base moves on, and a page the same as theirs is no longer unsaved. */
    announce: (page: EditablePage, sent: PageContent) => session.current?.announce(page, sent),
  };
}
