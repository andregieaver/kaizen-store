import { RealtimeClient, type RealtimeChannel } from "@supabase/realtime-js";

import { fillWords } from "@/lib/admin-fill";
import type { PageContent } from "@/lib/page-content";
import { LiveDraft, pageHash, type Wire } from "@/lib/page-live";
import type { EditablePage } from "@/server/pages";

import type { LiveCanvas, LiveHost, LivePeer } from "./page-live";
import { publicVar } from "@/lib/public-env";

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
 * One editor's live session on a page (D989), loaded by `useLivePage` only once someone else has the page open, so neither the shared
 * draft nor Supabase's realtime client is in the builder's first scripts (bloat review step 2.31). It joins the page's channel and keeps
 * one shared draft with every editor there (`LiveDraft`): what changes here goes out five times a second, what others change comes into
 * the page as it is heard, and an editor that joins is sent the whole draft. A part someone else opened first is theirs (`taken`), and a
 * change here that would touch it is not made, and said. A save here tells the others, whose base moves on.
 */
export class LiveSession {
  private readonly me = `w${Math.random().toString(36).slice(2, 12)}`;
  private readonly host: () => LiveHost;
  private readonly show: (canvas: LiveCanvas | null) => void;
  private readonly draft: LiveDraft | null = null;
  private readonly peers = new Map<string, LivePeer>();
  /** Pieces of a whole draft, until all have come. */
  private readonly pieces = new Map<string, { base: string; parts: Wire[][]; n: number }>();
  private mine: { part: string | null; since: number } = { part: null, since: 0 };
  private taken: ReadonlyMap<string, LivePeer> = new Map();
  private held: ReadonlySet<string> = new Set();
  private lost: string | null = null;
  private channel: RealtimeChannel | null = null;
  private client: RealtimeClient | null = null;
  private timers: number[] = [];
  private stopped = false;

  constructor(topic: string, host: () => LiveHost, show: (canvas: LiveCanvas | null) => void) {
    this.host = host;
    this.show = show;
    const url = publicVar.supabaseUrl();
    const key = publicVar.supabaseKey();
    const { saved, content } = host();
    if (!url || !key || !saved) return;
    // The shared draft starts from the page as last saved, and what this editor changed since is its own first change.
    this.draft = new LiveDraft(this.me, saved.draft, saved.updatedAt);
    this.draft.see(content);
    try {
      const realtime = new RealtimeClient(`${url}/realtime/v1`, { params: { apikey: key } });
      this.client = realtime;
      const joining = realtime.channel(topic, { config: { broadcast: { self: false } } });
      for (const event of ["h", "b", "u", "q", "s", "v"]) {
        joining.on("broadcast", { event }, (message: { payload?: unknown }) => {
          const payload = message.payload;
          if (payload && typeof payload === "object") this.hear(event, payload as Payload);
        });
      }
      joining.subscribe((status: string) => {
        if (this.stopped) return;
        if (status !== "SUBSCRIBED") {
          this.channel = null;
          this.pause();
          this.show(null);
          return;
        }
        // Joined (or back after a break): who is here, and every draft on the page, both ways.
        this.channel = joining;
        this.resume();
        this.update();
        this.seen(this.host().content);
        this.sayHere();
        this.post("q", { s: this.me });
        this.sendState(null);
      });
    } catch {
      // No live editing here: the beat and the save's check go on.
    }
    window.addEventListener("pagehide", this.bye);
  }

  /** Leaves the channel: said to the others, who stop showing this editor at once. */
  stop() {
    this.stopped = true;
    this.bye();
    window.removeEventListener("pagehide", this.bye);
    this.pause();
    this.channel = null;
    const client = this.client;
    if (client) void client.removeAllChannels().then(() => client.disconnect()).catch(() => undefined);
  }

  /** The part this editor has open, said at once; one someone else opened first stays theirs. */
  readonly focus = (part: string | null) => {
    if (this.mine.part === part) return;
    this.mine = { part, since: Date.now() };
    this.update();
    this.sayHere();
  };

  /** A change made here: taken into the draft, unless it touches a part someone else holds, which goes back as it was. */
  seen(page: PageContent) {
    const draft = this.draft;
    if (!draft || !this.channel || !draft.see(page, this.held).refused) return;
    this.host().setContent(draft.current);
    this.heldBack();
  }

  /** Undo and redo (D305) with others on the page: only this editor's own changes go back. */
  rebase(target: PageContent): PageContent {
    if (!this.draft || !this.channel) return target;
    const out = this.draft.rebase(target, this.held);
    if (out.refused) this.heldBack();
    return out.content;
  }

  /** Tells the others this editor saved (`sent` as sent): their base moves on, and a page the same as theirs is no longer unsaved. */
  announce(page: Pick<EditablePage, "updatedAt" | "version">, sent: PageContent) {
    const me = this.host().me;
    if (!this.channel || !me) return;
    this.post("v", { s: this.me, n: me.name, ...(page.version !== undefined && { v: page.version }), at: page.updatedAt, h: pageHash(sent) });
  }

  private readonly bye = () => this.post("b", { s: this.me });

  private post(event: string, payload: Payload) {
    void this.channel?.send({ type: "broadcast", event, payload }).catch(() => undefined);
  }

  private sayHere() {
    const me = this.host().me;
    if (me) this.post("h", { s: this.me, a: me.id, n: me.name, p: this.mine.part, t: this.mine.since });
  }

  private sendState(to: string | null) {
    const draft = this.draft;
    if (!draft) return;
    const batch = Math.random().toString(36).slice(2, 10);
    const parts = chunked(draft.state(true));
    parts.forEach((w, i) => this.post("s", { s: this.me, to, base: draft.base, k: batch, i, n: parts.length, w }));
  }

  private say(words: string, name: string | null | undefined) {
    const host = this.host();
    host.say(fillWords(words, { name: name ?? host.words.liveSomeone }));
  }

  private heldBack() {
    this.say(this.host().words.liveHeldBack, [...this.taken.values()][0]?.name);
  }

  private merge() {
    const draft = this.draft;
    if (!draft) return;
    const host = this.host();
    host.setContent((current) => draft.merged(current, this.held));
    host.setDirty(true);
  }

  /** What changes here goes out in batches; who is here is said every ten seconds, and who went quiet is gone. */
  private resume() {
    if (this.timers.length > 0) return;
    const send = window.setInterval(() => {
      for (const w of chunked(this.draft?.take() ?? [])) this.post("u", { s: this.me, w });
    }, SEND_EVERY_MS);
    const here = window.setInterval(() => {
      this.sayHere();
      const now = Date.now();
      const gone = [...this.peers].filter(([, peer]) => now - peer.seen > GONE_AFTER_MS);
      for (const [id] of gone) this.peers.delete(id);
      if (gone.length > 0) this.update();
    }, HERE_EVERY_MS);
    this.timers = [send, here];
  }

  private pause() {
    for (const timer of this.timers) window.clearInterval(timer);
    this.timers = [];
  }

  /**
   * The parts others hold: each one's open part, unless this editor opened it first (the earlier wins; at once, the lower window). One
   * this editor opened at the same moment as someone who was first is closed by the builder (`taken`), and said why.
   */
  private update() {
    const taken = new Map<string, LivePeer>();
    const { part, since } = this.mine;
    for (const peer of this.peers.values()) {
      if (!peer.part) continue;
      if (peer.part === part && (since < peer.since || (since === peer.since && this.me < peer.session))) continue;
      const first = taken.get(peer.part);
      if (!first || peer.since < first.since) taken.set(peer.part, peer);
    }
    this.taken = taken;
    this.held = this.draft ? this.draft.holding(taken.keys()) : new Set();
    const lost = part ? taken.get(part) : undefined;
    if (lost && lost.session !== this.lost) this.say(this.host().words.liveTaken, lost.name);
    this.lost = lost?.session ?? null;
    if (this.channel) this.show({ peers: [...this.peers.values()], taken, onFocus: this.focus });
  }

  private hear(event: string, payload: Payload) {
    const from = text(payload.s);
    const draft = this.draft;
    if (!from || from === this.me || !draft) return;
    if (event === "h") {
      const account = text(payload.a);
      if (!account) return;
      const known = this.peers.has(from);
      const since = typeof payload.t === "number" ? payload.t : 0;
      this.peers.set(from, { session: from, account, name: text(payload.n), colour: colourOf(account), part: text(payload.p), since, seen: Date.now() });
      this.update();
      // Someone new hears who is here at once.
      if (!known) this.sayHere();
    } else if (event === "b") {
      if (this.peers.delete(from)) this.update();
    } else if (event === "u") {
      if (Array.isArray(payload.w) && draft.hear(payload.w as Wire[])) this.merge();
    } else if (event === "q") {
      this.sayHere();
      this.sendState(from);
    } else if (event === "s") {
      const to = payload.to === null ? null : text(payload.to);
      const base = text(payload.base);
      const k = text(payload.k);
      const i = payload.i;
      const n = payload.n;
      if ((to !== null && to !== this.me) || !base || !k || typeof i !== "number" || typeof n !== "number" || !Array.isArray(payload.w) || n > 500) return;
      const id = `${from}:${k}`;
      const got = this.pieces.get(id) ?? { base, parts: [], n };
      got.parts[i] = payload.w as Wire[];
      this.pieces.set(id, got);
      if (got.parts.filter(Boolean).length < n) return;
      this.pieces.delete(id);
      if (draft.hearState(base, got.parts.flat())) this.merge();
    } else if (event === "v") {
      const at = text(payload.at);
      if (!at) return;
      // A page that keeps no versions says none (`v` left out).
      const version = payload.v === null ? null : (text(payload.v) ?? undefined);
      const host = this.host();
      host.setSaved((page) => (page ? { ...page, updatedAt: at, ...("v" in payload && version !== undefined && { version }) } : page));
      if (payload.h === pageHash(host.content)) host.setDirty(false);
      this.say(host.words.liveSaved, text(payload.n));
    }
  }
}
