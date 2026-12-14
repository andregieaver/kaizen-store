"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";

import type { RealtimeChannel } from "@supabase/realtime-js";

import { fillWords } from "@/lib/admin-fill";
import type { PageContent } from "@/lib/page-content";
import { LiveDraft, pageHash, type Wire } from "@/lib/page-live";
import { isLiveTopic, type PageLive } from "@/lib/page-presence";
import type { EditablePage } from "@/server/pages";

/** Someone else editing the page live: their window (`session`), account, name and colour, and the part they have open since when. */
export type LivePeer = { session: string; account: string; name: string | null; colour: string; part: string | null; since: number; seen: number };

/** What the canvas draws and does (D989): the others, the parts they hold, and where to say which part this editor has open. */
export type LiveCanvas = { peers: readonly LivePeer[]; taken: ReadonlyMap<string, LivePeer>; onFocus: (part: string | null) => void };

/** Changes made here go out at most this often (typing is many changes): five times a second. */
const SEND_EVERY_MS = 200;
/** An editor says it is there this often, and counts as gone after three silences. */
const HERE_EVERY_MS = 10_000;
const GONE_AFTER_MS = 30_000;
/** A message's changes stay under this many characters (the channel's limit is larger). */
const CHUNK = 100_000;

/** Each person's colour on the canvas, by their account: the same in every window. */
const COLOURS = ["#e11d48", "#2563eb", "#059669", "#d97706", "#7c3aed", "#0891b2", "#db2777", "#65a30d"];
function colourOf(account: string): string {
  let h = 0;
  for (let i = 0; i < account.length; i++) h = (h * 31 + account.charCodeAt(i)) >>> 0;
  return COLOURS[h % COLOURS.length];
}

function chunked(wires: Wire[]): Wire[][] {
  const out: Wire[][] = [];
  let part: Wire[] = [];
  let size = 0;
  for (const wire of wires) {
    const n = wire[0].length + wire[1].length + 32;
    if (size + n > CHUNK && part.length > 0) {
      out.push(part);
      part = [];
      size = 0;
    }
    part.push(wire);
    size += n;
  }
  if (part.length > 0) out.push(part);
  return out;
}

type Payload = Record<string, unknown>;
const text = (value: unknown): string | null => (typeof value === "string" && value.length <= 200 ? value : null);

/**
 * Editing a page together, live (D989, `docs/rules/admin/website.md`). While someone else has the page open (the beat says so, D987),
 * joins its channel (`live.topic`, handed to who may change the page) and keeps one shared draft with every editor there
 * (`LiveDraft`): what changes here goes out five times a second, what others change comes into the page as it is heard, and an editor
 * that joins is sent the whole draft. It also says which part this editor has open (`onFocus`): a part someone else opened first is
 * theirs (`taken`), and a change here that would touch it is not made, and said (`say`). A save here tells the others, whose base
 * moves on so their next save is no conflict. Without the realtime settings, or the channel, nothing happens: the beat and the save's
 * check go on as before.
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
  words: { liveHeldBack: string; liveSaved: string; liveTaken: string; liveSomeone: string };
}) {
  const [session] = useState(() => `w${Math.random().toString(36).slice(2, 12)}`);
  const [peers, setPeers] = useState<ReadonlyMap<string, LivePeer>>(new Map());
  const [mine, setMine] = useState<{ part: string | null; since: number }>({ part: null, since: 0 });
  const [joined, setJoined] = useState(false);
  const draft = useRef<LiveDraft | null>(null);
  const channel = useRef<RealtimeChannel | null>(null);
  const latest = useRef(content);
  useEffect(() => {
    latest.current = content;
  }, [content]);

  // The parts others hold: each one's open part, unless this editor opened it first (the earlier wins; at once, the lower window).
  const taken = useMemo(() => {
    const out = new Map<string, LivePeer>();
    for (const peer of peers.values()) {
      if (!peer.part) continue;
      if (peer.part === mine.part && (mine.since < peer.since || (mine.since === peer.since && session < peer.session))) continue;
      const held = out.get(peer.part);
      if (!held || peer.since < held.since) out.set(peer.part, peer);
    }
    return out;
  }, [peers, mine, session]);
  const held = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => {
    held.current = draft.current ? draft.current.holding(taken.keys()) : new Set();
  }, [taken, joined]);

  // Joined while someone else is on the page, or still here.
  const topic = live && isLiveTopic(live.topic) && (others > 0 || peers.size > 0) ? live.topic : null;

  const post = (event: string, payload: Payload) => void channel.current?.send({ type: "broadcast", event, payload }).catch(() => undefined);
  const sayHere = useEffectEvent(() => {
    if (!live) return;
    post("h", { s: session, a: live.me.id, n: live.me.name, p: mine.part, t: mine.since });
  });
  const sendState = useEffectEvent((to: string | null) => {
    const now = draft.current;
    if (!now) return;
    const batch = Math.random().toString(36).slice(2, 10);
    const parts = chunked(now.state(true));
    parts.forEach((w, i) => post("s", { s: session, to, base: now.base, k: batch, i, n: parts.length, w }));
  });
  const merge = useEffectEvent(() => {
    const now = draft.current;
    if (!now) return;
    setContent((current) => now.merged(current, held.current));
    setDirty(true);
  });
  const nameOf = (peer: { name: string | null } | undefined) => peer?.name ?? words.liveSomeone;

  // Pieces of a whole draft, until all have come.
  const pieces = useRef(new Map<string, { base: string; parts: Wire[][]; n: number }>());
  const hear = useEffectEvent((event: string, payload: Payload) => {
    const from = text(payload.s);
    const now = draft.current;
    if (!from || from === session || !now) return;
    if (event === "h") {
      const account = text(payload.a);
      if (!account) return;
      const part = text(payload.p);
      const since = typeof payload.t === "number" ? payload.t : 0;
      const known = peers.get(from);
      setPeers((list) => new Map(list).set(from, { session: from, account, name: text(payload.n), colour: colourOf(account), part, since, seen: Date.now() }));
      // Someone new hears who is here at once.
      if (!known) sayHere();
    } else if (event === "b") {
      setPeers((list) => {
        const next = new Map(list);
        next.delete(from);
        return next;
      });
    } else if (event === "u") {
      if (Array.isArray(payload.w) && now.hear(payload.w as Wire[])) merge();
    } else if (event === "q") {
      sayHere();
      sendState(from);
    } else if (event === "s") {
      const to = payload.to === null ? null : text(payload.to);
      const base = text(payload.base);
      const k = text(payload.k);
      const i = payload.i;
      const n = payload.n;
      if ((to !== null && to !== session) || !base || !k || typeof i !== "number" || typeof n !== "number" || !Array.isArray(payload.w) || n > 500) return;
      const id = `${from}:${k}`;
      const got = pieces.current.get(id) ?? { base, parts: [], n };
      got.parts[i] = payload.w as Wire[];
      pieces.current.set(id, got);
      if (got.parts.filter(Boolean).length < n) return;
      pieces.current.delete(id);
      if (now.hearState(base, got.parts.flat())) merge();
    } else if (event === "v") {
      const at = text(payload.at);
      if (!at) return;
      // A page that keeps no versions says none (`v` left out).
      const version = payload.v === null ? null : (text(payload.v) ?? undefined);
      setSaved((page) => (page ? { ...page, updatedAt: at, ...("v" in payload && version !== undefined && { version }) } : page));
      if (payload.h === pageHash(latest.current)) setDirty(false);
      say(fillWords(words.liveSaved, { name: text(payload.n) ?? words.liveSomeone }));
    }
  });

  // The shared draft starts from the page as last saved, and what this editor changed since is its own first change.
  const start = useEffectEvent((): boolean => {
    if (draft.current) return true;
    if (!saved) return false;
    draft.current = new LiveDraft(session, saved.draft, saved.updatedAt);
    draft.current.see(latest.current);
    return true;
  });

  // The channel: joined while there is someone to edit with.
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!topic || !url || !key || !start()) return;
    let stopped = false;
    let client: { removeAllChannels: () => Promise<unknown>; disconnect: () => Promise<unknown> } | null = null;
    void (async () => {
      try {
        const { RealtimeClient } = await import("@supabase/realtime-js");
        if (stopped) return;
        const realtime = new RealtimeClient(`${url}/realtime/v1`, { params: { apikey: key } });
        client = realtime;
        const joining = realtime.channel(topic, { config: { broadcast: { self: false } } });
        for (const event of ["h", "b", "u", "q", "s", "v"]) {
          joining.on("broadcast", { event }, (message: { payload?: unknown }) => {
            const payload = message.payload;
            if (payload && typeof payload === "object") hear(event, payload as Payload);
          });
        }
        joining.subscribe((status: string) => {
          if (stopped) return;
          if (status !== "SUBSCRIBED") {
            channel.current = null;
            setJoined(false);
            return;
          }
          channel.current = joining;
          setJoined(true);
          // Joined (or back after a break): who is here, and every draft on the page, both ways.
          sayHere();
          post("q", { s: session });
          sendState(null);
        });
      } catch {
        // No live editing here: the beat and the save's check go on.
      }
    })();
    const bye = () => post("b", { s: session });
    window.addEventListener("pagehide", bye);
    return () => {
      stopped = true;
      bye();
      window.removeEventListener("pagehide", bye);
      channel.current = null;
      setJoined(false);
      setPeers(new Map());
      if (client) void client.removeAllChannels().then(() => client?.disconnect()).catch(() => undefined);
    };
  }, [topic, session]);

  // What changes here goes out in batches; who is here is said every ten seconds, and who went quiet is gone.
  useEffect(() => {
    if (!joined) return;
    const send = window.setInterval(() => {
      const wires = draft.current?.take() ?? [];
      for (const w of chunked(wires)) post("u", { s: session, w });
    }, SEND_EVERY_MS);
    const here = window.setInterval(() => {
      sayHere();
      const now = Date.now();
      setPeers((list) => ([...list.values()].some((peer) => now - peer.seen > GONE_AFTER_MS) ? new Map([...list].filter(([, peer]) => now - peer.seen <= GONE_AFTER_MS)) : list));
    }, HERE_EVERY_MS);
    return () => {
      window.clearInterval(send);
      window.clearInterval(here);
    };
  }, [joined, session]);

  // A change made here: taken into the draft, unless it touches a part someone else holds, which goes back as it was.
  const seen = useEffectEvent((page: PageContent) => {
    const now = draft.current;
    if (!now || !joined || !now.see(page, held.current).refused) return;
    setContent(now.current);
    say(fillWords(words.liveHeldBack, { name: nameOf([...taken.values()][0]) }));
  });
  useEffect(() => seen(content), [content, joined]);

  // This editor's open part, said at once.
  useEffect(() => {
    if (joined) sayHere();
  }, [mine, joined]);
  // Opened at the same moment as someone else, who was first: the builder closes it (`taken`), and says why.
  const lost = mine.part ? (taken.get(mine.part) ?? null) : null;
  const tellLost = useEffectEvent((peer: LivePeer) => say(fillWords(words.liveTaken, { name: nameOf(peer) })));
  useEffect(() => {
    if (lost) tellLost(lost);
  }, [lost]);

  const onFocus = useCallback((part: string | null) => setMine((now) => (now.part === part ? now : { part, since: Date.now() })), []);
  const canvas = useMemo<LiveCanvas | null>(() => (joined ? { peers: [...peers.values()], taken, onFocus } : null), [joined, peers, taken, onFocus]);

  return {
    canvas,
    /** Undo and redo (D305) with others on the page: only this editor's own changes go back. */
    rebase(target: PageContent): PageContent {
      const now = draft.current;
      if (!now || !joined) return target;
      const out = now.rebase(target, held.current);
      if (out.refused) say(fillWords(words.liveHeldBack, { name: nameOf([...taken.values()][0]) }));
      return out.content;
    },
    /** Tells the others this editor saved (`content` as sent): their base moves on, and a page the same as theirs is no longer unsaved. */
    announce(page: EditablePage, sent: PageContent) {
      if (!joined || !live) return;
      post("v", { s: session, n: live.me.name, ...(page.version !== undefined && { v: page.version }), at: page.updatedAt, h: pageHash(sent) });
    },
  };
}
