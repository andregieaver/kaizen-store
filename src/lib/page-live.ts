/**
 * A page edited by several people at once, live (D989, `docs/rules/admin/website.md`): one shared draft that every open editor holds,
 * kept the same in each by small changes sent between them. Pure: no browser, no server; `page-live.tsx` carries the changes.
 *
 * The page is held as registers, each the last value written to one place, and each value carries a stamp (a counter every editor
 * moves past each stamp it hears, and who wrote it), so that every editor, hearing the same changes in any order, keeps the same
 * value: the later stamp wins.
 * - `r:{key}`: a setting of the page's own (its title, address, search texts, CSS…), every key of `PageContent` but its rows and texts.
 * - `t:{locale}:{key}`: one text in another language (`block.{id}.text`).
 * - `n:{id}`: a row, column or component's own settings, without the parts it holds.
 * - `p:{id}`: where a part is, `[list, place]`, or null once taken off the page. A list is the page's rows (`rows`), a row's columns
 *   (`{row}.c`), a column's components (`{column}.b`), a Columns component's columns (`{block}.c`) or a panel's components
 *   (`{block}.i:{item}`); the place is a fractional index (`between()`), so a part put in or moved writes its own register only.
 */
import { holdsPanels } from "./block-walk";
import type { PageBlock, PageColumn, PageContent, PageRow } from "./page-content";

/** Whether a value heard is one a register can hold: JSON, a part's own settings under its own id, a place or none. */
function sound(key: string, v: string): boolean {
  if (v === "") return key.startsWith("r:") || key.startsWith("t:");
  let parsed: unknown;
  try {
    parsed = JSON.parse(v);
  } catch {
    return false;
  }
  if (key.startsWith("n:")) return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) && (parsed as { id?: unknown }).id === key.slice(2);
  if (key.startsWith("p:")) return parsed === null || (Array.isArray(parsed) && parsed.length === 2 && typeof parsed[0] === "string" && typeof parsed[1] === "string" && /^[0-9a-z]+$/.test(parsed[1]));
  return true;
}

/** One change on the wire: the register, its value as JSON (`""` for none), and its stamp (the counter and who wrote it). */
export type Wire = [key: string, value: string, clock: number, origin: string];

type Register = { v: string; c: number; o: string };
type Kind = "row" | "column" | "block";
type Part = PageRow | PageColumn | PageBlock;
type Place = [list: string, at: string];

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

/**
 * A place between two others, as text that sorts between them (`null`: the start or the end of the list). Never ends in "0", so there is
 * always room before it.
 */
export function between(low: string | null, high: string | null): string {
  const a = low ?? "";
  let b = high;
  let out = "";
  for (let i = 0; ; i++) {
    const da = i < a.length ? DIGITS.indexOf(a[i]) : 0;
    const db = b !== null && i < b.length ? DIGITS.indexOf(b[i]) : DIGITS.length;
    if (da === db) {
      out += DIGITS[da];
      continue;
    }
    const mid = Math.floor((da + db) / 2);
    if (mid > da) return out + DIGITS[mid];
    // Next to each other: low's digit, then anything after the rest of low.
    out += DIGITS[da];
    b = null;
  }
}

/** The part that holds a list (null for the page's rows). */
const ownerOf = (list: string | null | undefined): string | null => {
  if (!list || list === "rows") return null;
  const dot = list.lastIndexOf(".");
  return dot > 0 ? list.slice(0, dot) : null;
};

/** The part a text in another language belongs to (`block.{id}.text`), if any. */
const partOfText = (key: string): string | null => /^[a-z]+\.([^.]+)\./.exec(key)?.[1] ?? null;

const kindIn = (list: string): Kind => (list === "rows" ? "row" : list.endsWith(".c") ? "column" : "block");

/** The lists a part holds, with what is in each. */
function listsOf(part: Part, kind: Kind): [string, Part[]][] {
  if (kind === "row") return [[`${part.id}.c`, (part as PageRow).columns]];
  if (kind === "column") return [[`${part.id}.b`, (part as PageColumn).blocks]];
  const block = part as PageBlock;
  if (block.type === "columns") return [[`${part.id}.c`, block.columns]];
  if (holdsPanels(block)) return block.items.map((item) => [`${part.id}.i:${item.id}`, item.blocks ?? []]);
  return [];
}

// What a part's own register holds, kept per object: the builder never changes a part in place, it makes a new one.
const ownTexts = new WeakMap<object, string>();
/** A part's own settings as JSON, without the parts it holds (a panel that holds components says `blocks: true`). */
function ownText(part: Part, kind: Kind): string {
  const known = ownTexts.get(part);
  if (known !== undefined) return known;
  let own: unknown = part;
  if (kind === "row") own = { ...part, columns: undefined };
  else if (kind === "column") own = { ...part, blocks: undefined };
  else {
    const block = part as PageBlock;
    if (block.type === "columns") own = { ...block, columns: undefined };
    else if (holdsPanels(block)) own = { ...block, items: block.items.map((item) => (item.blocks ? { ...item, blocks: true } : item)) };
  }
  const text = JSON.stringify(own);
  ownTexts.set(part, text);
  return text;
}

const valueTexts = new WeakMap<object, string>();
/** A value as JSON, `""` for none. */
function textOf(value: unknown): string {
  if (value === undefined) return "";
  if (typeof value !== "object" || value === null) return JSON.stringify(value);
  const known = valueTexts.get(value);
  if (known !== undefined) return known;
  const text = JSON.stringify(value);
  valueTexts.set(value, text);
  return text;
}

/** The longest run of parts already in the list's new order (by their old places), preferring parts that are held (they must not move). */
function kept(places: number[], weight: (i: number) => number): Set<number> {
  const best: number[] = [];
  const from: number[] = [];
  for (let i = 0; i < places.length; i++) {
    best[i] = -1;
    from[i] = -1;
    const here = places[i];
    best[i] = weight(i);
    for (let j = 0; j < i; j++) {
      if (places[j] < here && best[j] + weight(i) > best[i]) {
        best[i] = best[j] + weight(i);
        from[i] = j;
      }
    }
  }
  let end = -1;
  for (let i = 0; i < places.length; i++) if (best[i] >= 0 && (end < 0 || best[i] > best[end])) end = i;
  const out = new Set<number>();
  for (let i = end; i >= 0; i = from[i]) out.add(i);
  return out;
}

/** A page as registers without places: its values (`r:`, `t:`, `n:`), its lists in order, and the list each part is in. */
type Shape = { values: Map<string, string>; lists: Map<string, string[]>; where: Map<string, string> };

const shapes = new WeakMap<PageContent, Shape>();
function shapeOf(content: PageContent): Shape {
  const known = shapes.get(content);
  if (known) return known;
  const values = new Map<string, string>();
  const lists = new Map<string, string[]>();
  const where = new Map<string, string>();
  for (const [key, value] of Object.entries(content)) {
    if (key === "rows" || key === "translations" || value === undefined) continue;
    values.set(`r:${key}`, textOf(value));
  }
  for (const [locale, texts] of Object.entries(content.translations ?? {})) {
    for (const [key, value] of Object.entries(texts)) values.set(`t:${locale}:${key}`, textOf(value));
  }
  const walk = (list: string, children: Part[]) => {
    const kind = kindIn(list);
    // A part twice on the page is there once: the first.
    const fresh = children.filter((child) => !where.has(child.id));
    for (const child of fresh) where.set(child.id, list);
    lists.set(list, fresh.map((child) => child.id));
    for (const child of fresh) {
      values.set(`n:${child.id}`, ownText(child, kind));
      for (const [inner, held] of listsOf(child, kind)) walk(inner, held);
    }
  };
  walk("rows", content.rows);
  const shape = { values, lists, where };
  shapes.set(content, shape);
  return shape;
}

/** What a local change did: whether a part held by someone else was left as it was. */
export type Applied = { refused: boolean };

/**
 * One editor's copy of the shared draft. `see()` takes a change made here and queues what to send; `hear()` takes what others sent;
 * `merged()` is the page with both.
 */
export class LiveDraft {
  private regs = new Map<string, Register>();
  private places = new Map<string, Place | null>();
  private clock = 0;
  private heard = 0;
  private built: { from: PageContent; heard: number; out: PageContent } | null = null;
  private outbox: Wire[] = [];
  /** Every page this draft has taken in or made: seen again (a state update run twice), it is no new change. */
  private known = new WeakSet<PageContent>();
  /** The page as this draft has it. */
  current: PageContent;

  /** `me`: this editor's own name on the wire; `base`: when the draft it read was saved, so the newer of two drafts wins. */
  constructor(
    readonly me: string,
    content: PageContent,
    public base: string,
  ) {
    this.current = content;
    this.known.add(content);
    const { values, lists } = shapeOf(content);
    for (const [key, value] of values) this.put(key, { v: value, c: 0, o: base });
    for (const [list, ids] of lists) {
      let at: string | null = null;
      for (const id of ids) {
        at = between(at, null);
        this.put(`p:${id}`, { v: JSON.stringify([list, at]), c: 0, o: base });
      }
    }
  }

  /** The changes made here since last asked, to send. */
  take(): Wire[] {
    const out = this.outbox;
    this.outbox = [];
    return out;
  }

  /** Everything this draft holds (`all`), or only what was changed since the draft was read: what another editor is sent on joining. */
  state(all: boolean): Wire[] {
    const out: Wire[] = [];
    for (const [key, r] of this.regs) if (all || r.c > 0) out.push([key, r.v, r.c, r.o]);
    return out;
  }

  /** Takes changes heard from another editor; true when any was newer than this draft's. */
  hear(wires: readonly Wire[]): boolean {
    let changed = false;
    for (const wire of wires) {
      if (!Array.isArray(wire) || wire.length !== 4) continue;
      const [key, v, c, o] = wire;
      if (typeof key !== "string" || typeof v !== "string" || typeof c !== "number" || typeof o !== "string" || !Number.isFinite(c)) continue;
      if (!/^[rtnp]:./.test(key) || !sound(key, v)) continue;
      if (c > this.clock) this.clock = c;
      const now = this.regs.get(key);
      if (now && !(c > now.c || (c === now.c && o > now.o))) continue;
      if (!this.put(key, { v, c, o })) continue;
      changed = true;
    }
    if (changed) this.heard++;
    return changed;
  }

  /**
   * Takes another editor's whole draft (`hear()` for each part of it): one read from a newer save replaces what this one read (its own
   * changes stay); one read from an older save brings its changes only.
   */
  hearState(base: string, wires: readonly Wire[]): boolean {
    if (base > this.base) {
      const before = new Map([...this.regs].map(([key, r]) => [key, r.v]));
      for (const [key, r] of [...this.regs]) {
        if (r.c !== 0) continue;
        this.regs.delete(key);
        if (key.startsWith("p:")) this.places.delete(key.slice(2));
      }
      this.base = base;
      this.heard++;
      this.hear(wires);
      // A change only where a value differs: the same draft saved again is none.
      return before.size !== this.regs.size || [...this.regs].some(([key, r]) => before.get(key) !== r.v);
    }
    return this.hear(base < this.base ? wires.filter((wire) => Array.isArray(wire) && wire[2] > 0) : wires);
  }

  /**
   * A change made here: what differs from the draft is written with a new stamp and queued to send, except where it touches a part in
   * `held` (parts someone else is editing, with what they hold), which stays as it is.
   */
  see(content: PageContent, held: ReadonlySet<string> = new Set()): Applied {
    if (this.known.has(content)) return { refused: false };
    const refused = this.write(content, held, false);
    this.known.add(content);
    this.current = refused ? this.build(content) : content;
    this.known.add(this.current);
    return { refused };
  }

  /**
   * Undo and redo with others on the page (`target`: the page as this editor had it): goes back only where this editor wrote last, so
   * what others did since stays. The page that makes.
   */
  rebase(target: PageContent, held: ReadonlySet<string> = new Set()): { content: PageContent; refused: boolean } {
    const refused = this.write(target, held, true);
    this.current = this.build(target);
    this.known.add(this.current);
    return { content: this.current, refused };
  }

  /**
   * The page with what was heard, from the page as it is now (`now`, which a change made here may have moved on: it is taken first).
   * Gives the same page back for the same input, so it can run inside a state update.
   */
  merged(now: PageContent, held: ReadonlySet<string> = new Set()): PageContent {
    if (this.built && this.built.from === now && this.built.heard === this.heard) return this.built.out;
    if (!this.known.has(now)) this.see(now, held);
    const out = this.build(now);
    this.known.add(out);
    this.current = out;
    this.built = { from: now, heard: this.heard, out };
    return out;
  }

  /** The parts `ids` hold, at every depth, with themselves: what someone editing them holds. */
  holding(ids: Iterable<string>): Set<string> {
    const out = new Set<string>();
    const inside = new Map<string, string[]>();
    for (const [child, place] of this.places) {
      const owner = place && ownerOf(place[0]);
      if (owner) inside.set(owner, [...(inside.get(owner) ?? []), child]);
    }
    const add = (id: string) => {
      if (out.has(id)) return;
      out.add(id);
      for (const child of inside.get(id) ?? []) add(child);
    };
    for (const id of ids) if (this.places.get(id)) add(id);
    return out;
  }

  private put(key: string, r: Register): boolean {
    const now = this.regs.get(key);
    if (now && now.v === r.v && now.c === r.c && now.o === r.o) return false;
    if (key.startsWith("p:")) {
      let place: Place | null = null;
      try {
        const parsed: unknown = JSON.parse(r.v || "null");
        if (Array.isArray(parsed) && parsed.length === 2 && typeof parsed[0] === "string" && typeof parsed[1] === "string") place = [parsed[0], parsed[1]];
      } catch {
        return false;
      }
      this.places.set(key.slice(2), place);
    }
    this.regs.set(key, r);
    return true;
  }

  /**
   * Writes what `content` changed from the page this draft last had (`current`, which it was made from), with a new stamp; true when
   * it touched a part someone else holds, and then nothing is written. Not from the registers: they may hold changes heard since, which the page does not show yet, and which
   * a change made on that page must not write back. `ownOnly` (undo): only where this editor wrote last.
   */
  private write(content: PageContent, held: ReadonlySet<string>, ownOnly: boolean): boolean {
    const from = shapeOf(this.current);
    const to = shapeOf(content);
    const changes = new Map<string, string>();
    for (const [key, value] of to.values) if (from.values.get(key) !== value) changes.set(key, value);
    // A setting left out and a text gone are none; a part's own settings stay with it, as it may come back (undo).
    for (const key of from.values.keys()) if (!to.values.has(key) && !key.startsWith("n:")) changes.set(key, "");
    for (const id of from.where.keys()) if (!to.where.has(id)) changes.set(`p:${id}`, "null");
    const moved = new Set<string>();
    for (const [id, list] of to.where) if (from.where.get(id) !== list) moved.add(id);
    for (const [list, ids] of to.lists) {
      const before = from.lists.get(list) ?? [];
      const stay = ids.filter((id) => !moved.has(id));
      // Parts that stayed in the list but changed order: the fewest move, never one that is held.
      const keep = kept(
        stay.map((id) => before.indexOf(id)),
        (i) => (held.has(stay[i]) ? 1000 : 1),
      );
      stay.forEach((id, i) => {
        if (!keep.has(i)) moved.add(id);
      });
      let low: string | null = null;
      ids.forEach((id, i) => {
        const placeOf = (other: string) => {
          const place = this.places.get(other);
          return place && place[0] === list ? place[1] : null;
        };
        if (!moved.has(id)) {
          low = placeOf(id) ?? low;
          return;
        }
        let high: string | null = null;
        for (const next of ids.slice(i + 1)) if (!moved.has(next) && (high = placeOf(next)) !== null) break;
        if (low !== null && high !== null && low >= high) high = null;
        const at = between(low, high);
        changes.set(`p:${id}`, JSON.stringify([list, at]));
        low = at;
      });
    }
    const out: [string, string][] = [];
    for (const [key, value] of changes) {
      const now = this.regs.get(key);
      if (now?.v === value || (!now && (value === "" || value === "null"))) continue;
      if (ownOnly && !(now && now.c > 0 && now.o === this.me)) continue;
      // All or nothing: a column taken off with a component someone else holds in it is not taken off without it.
      if (this.touchesHeld(key, value, held)) return true;
      out.push([key, value]);
    }
    if (out.length === 0) return false;
    const c = ++this.clock;
    for (const [key, v] of out) {
      this.put(key, { v, c, o: this.me });
      this.outbox.push([key, v, c, this.me]);
    }
    return false;
  }

  private touchesHeld(key: string, value: string, held: ReadonlySet<string>): boolean {
    if (held.size === 0) return false;
    const id = key.slice(2);
    if (key.startsWith("n:")) return held.has(id);
    if (key.startsWith("t:")) {
      const part = partOfText(key.slice(key.indexOf(":", 2) + 1));
      return part !== null && held.has(part);
    }
    if (!key.startsWith("p:")) return false;
    if (held.has(id)) return true;
    const before = ownerOf(this.places.get(id)?.[0]);
    const after = ownerOf((JSON.parse(value) as Place | null)?.[0]);
    return (before !== null && held.has(before)) || (after !== null && held.has(after));
  }

  /** The page the registers make, reusing every part of `previous` that is unchanged (so React redraws only what changed). */
  private build(previous: PageContent): PageContent {
    const before = new Map<string, Part>();
    const index = (children: Part[], kind: Kind) => {
      for (const child of children) {
        before.set(child.id, child);
        for (const [list, inner] of listsOf(child, kind)) index(inner, kindIn(list));
      }
    };
    index(previous.rows, "row");

    const lists = new Map<string, [string, string][]>();
    for (const [id, place] of this.places) {
      if (!place) continue;
      const list = lists.get(place[0]);
      if (list) list.push([place[1], id]);
      else lists.set(place[0], [[place[1], id]]);
    }
    for (const list of lists.values()) list.sort((x, y) => (x[0] === y[0] ? (x[1] < y[1] ? -1 : 1) : x[0] < y[0] ? -1 : 1));

    const used = new Set<string>();
    const same = (a: readonly unknown[] | undefined, b: readonly unknown[]) => !!a && a.length === b.length && a.every((x, i) => x === b[i]);
    const listed = (list: string): Part[] => {
      const kind = kindIn(list);
      const out: Part[] = [];
      for (const [, id] of lists.get(list) ?? []) {
        const part = make(id, kind);
        if (part) out.push(part);
      }
      return out;
    };
    const make = (id: string, kind: Kind): Part | null => {
      if (used.has(id)) return null;
      const r = this.regs.get(`n:${id}`);
      if (!r) return null;
      used.add(id);
      const old = before.get(id);
      const unchanged = old !== undefined && ownText(old, kind) === r.v;
      const own = (unchanged ? old : JSON.parse(r.v)) as Part;
      if (kind === "row") {
        const columns = listed(`${id}.c`) as PageColumn[];
        return unchanged && same((old as PageRow).columns, columns) ? old : ({ ...own, columns } as PageRow);
      }
      if (kind === "column") {
        const blocks = listed(`${id}.b`) as PageBlock[];
        return unchanged && same((old as PageColumn).blocks, blocks) ? old : ({ ...own, blocks } as PageColumn);
      }
      const block = own as PageBlock;
      if (block.type === "columns") {
        const columns = listed(`${id}.c`) as PageColumn[];
        return unchanged && same((old as typeof block).columns, columns) ? old : ({ ...block, columns } as PageBlock);
      }
      if (holdsPanels(block)) {
        let changed = !unchanged;
        const items = block.items.map((item) => {
          const inner = listed(`${id}.i:${item.id}`) as PageBlock[];
          const marked = (item.blocks as unknown) === true || Array.isArray(item.blocks);
          if (!marked && inner.length === 0) {
            if (unchanged) return item;
            const rest = { ...item };
            delete rest.blocks;
            return rest;
          }
          if (unchanged && same(item.blocks, inner)) return item;
          changed = true;
          return { ...item, blocks: inner };
        });
        return changed ? ({ ...block, items } as PageBlock) : old!;
      }
      return own;
    };
    const rows = listed("rows") as PageRow[];

    const next: Record<string, unknown> = {};
    let differs = !same(previous.rows, rows);
    const words = new Map<string, Map<string, string>>();
    for (const [key, r] of this.regs) {
      if (key.startsWith("r:")) {
        if (r.v === "") continue;
        const name = key.slice(2);
        if (name === "rows" || name === "translations") continue;
        const old = (previous as Record<string, unknown>)[name];
        next[name] = textOf(old) === r.v ? old : JSON.parse(r.v);
        if (next[name] !== old) differs = true;
      } else if (key.startsWith("t:") && r.v !== "") {
        const cut = key.indexOf(":", 2);
        const locale = key.slice(2, cut);
        const texts = words.get(locale) ?? new Map<string, string>();
        texts.set(key.slice(cut + 1), r.v);
        words.set(locale, texts);
      }
    }
    for (const [name, value] of Object.entries(previous)) {
      if (name !== "rows" && name !== "translations" && value !== undefined && !(name in next)) differs = true;
    }
    const oldWords = previous.translations;
    let translations = oldWords;
    let wordsDiffer = Object.keys(oldWords ?? {}).some((locale) => !words.has(locale) && Object.keys(oldWords?.[locale] ?? {}).length > 0);
    const made: Record<string, Record<string, unknown>> = {};
    for (const [locale, texts] of words) {
      const old = oldWords?.[locale] as Record<string, unknown> | undefined;
      const record: Record<string, unknown> = {};
      let localeDiffers = !old || Object.keys(old).length !== texts.size;
      for (const [key, text] of texts) {
        const was = old?.[key];
        record[key] = textOf(was) === text ? was : JSON.parse(text);
        if (record[key] !== was) localeDiffers = true;
      }
      made[locale] = localeDiffers ? record : (old as Record<string, unknown>);
      if (localeDiffers) wordsDiffer = true;
    }
    if (wordsDiffer) {
      translations = made as PageContent["translations"];
      differs = true;
    }
    if (!differs) return previous;
    return { ...(next as Omit<PageContent, "rows">), rows, ...(translations && { translations }) } as PageContent;
  }
}

/** A short fingerprint of a page, the same in every editor whose page is the same, whatever order its settings were written in. */
export function pageHash(content: PageContent): string {
  let h = 0x811c9dc5;
  const feed = (text: string) => {
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
  };
  const walk = (value: unknown) => {
    if (Array.isArray(value)) {
      feed("[");
      for (const item of value) walk(item);
      feed("]");
    } else if (typeof value === "object" && value !== null) {
      feed("{");
      for (const key of Object.keys(value).sort()) {
        const inner = (value as Record<string, unknown>)[key];
        if (inner === undefined) continue;
        feed(key);
        walk(inner);
      }
      feed("}");
    } else if (value !== undefined) feed(JSON.stringify(value));
  };
  walk(content);
  return (h >>> 0).toString(36);
}
