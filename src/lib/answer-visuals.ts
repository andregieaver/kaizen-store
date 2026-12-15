/**
 * The AI manager's pictures (D1012): what its answer may draw besides words, read from a fenced block of the answer, checked here and drawn by
 * `AnswerVisual` (`src/components/admin/answer-visuals.tsx`). Pure: nothing here is HTML, and nothing is computed from the model's words but
 * the scale of a chart, a share of a total and the place of a box, so the figures stay the tools' (the prompt tells it to copy them).
 *
 * - ```chart: `{ "type": "line" | "area" | "bar" | "stacked" | "ranking" | "share" | "funnel" | "progress", "title", "labels", "series":
 *   [{ "name", "values" }], "format": "money" | "number" | "percent", "currency" }` (a ranking, share and funnel take the first series; a
 *   progress takes `value` and `target`). A pie is drawn as a share: bars with their part of the whole, easier to compare.
 * - ```stats: `[{ "label", "value", "change", "tone": "good" | "bad" | "neutral" }]`, the figures as the tools wrote them (text, never
 *   reformatted), or `{ "title", "tiles": [...] }`.
 * - ```diagram: `{ "title", "direction": "down" | "right", "nodes": [{ "id", "label", "highlight" }], "edges": [{ "from", "to", "label" }] }`,
 *   or ```mermaid with a flowchart (`flowchart TD`, `A[Paid] -->|ships| B(Shipped)`), which models write by habit.
 *
 * Anything else, or a block that does not read, is `problem`: the chat says it could not be drawn and keeps the block's text behind it.
 */

export type FigureFormat = { kind: "number" } | { kind: "percent" } | { kind: "money"; currency: string };

export type ChartSeries = { name: string; values: (number | null)[] };

export type ChartSpec =
  | { type: "line" | "area" | "bar" | "stacked"; title: string; labels: string[]; series: ChartSeries[]; format: FigureFormat }
  | { type: "ranking" | "share" | "funnel"; title: string; rows: { label: string; value: number | null }[]; format: FigureFormat }
  | { type: "progress"; title: string; value: number; target: number; format: FigureFormat };

export type StatTone = "good" | "bad" | "neutral";
export type StatTile = { label: string; value: string; change: string | null; tone: StatTone };

export type DiagramNode = { id: string; label: string; highlight: boolean };
export type DiagramEdge = { from: string; to: string; label: string | null };
export type DiagramSpec = { title: string; direction: "down" | "right"; nodes: DiagramNode[]; edges: DiagramEdge[] };

export type Visual =
  | { kind: "chart"; chart: ChartSpec }
  | { kind: "stats"; title: string; tiles: StatTile[] }
  | { kind: "diagram"; diagram: DiagramSpec }
  | { kind: "problem"; source: string };

/** The fence languages that draw a picture; any other is code, shown as written. */
export const VISUAL_LANGS = ["chart", "stats", "diagram", "mermaid"] as const;

/** The picture a fence's language names (```chart, and ```Chart: or ```stats, as a model may write it), or null for code. */
export function visualLangOf(lang: string | null): string | null {
  const name = lang?.toLowerCase().replace(/[^a-z]+$/, "") ?? "";
  return (VISUAL_LANGS as readonly string[]).includes(name) ? name : null;
}

/** What a picture holds at most: more is cut, so an answer never draws a wall. */
export const LIMITS = { labels: 60, series: 6, rows: 20, tiles: 8, nodes: 30, edges: 60, text: 80 } as const;

const CHART_TYPES = ["line", "area", "bar", "stacked", "ranking", "share", "funnel", "progress"] as const;

type Json = unknown;
const isObject = (value: Json): value is Record<string, Json> => typeof value === "object" && value !== null && !Array.isArray(value);

/** A text of the picture: a string or a number written as one, its spaces folded, cut at `LIMITS.text`; never markup (React escapes it). */
function text(value: Json, max: number = LIMITS.text): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return "";
  const folded = value.replace(/\s+/g, " ").trim();
  return folded.length > max ? `${folded.slice(0, max - 1)}…` : folded;
}

/** A figure: a finite number, or a string that is only a plain number ("1234.5"); a missing one is null (a gap, never a zero). */
function figure(value: Json): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value.trim())) return Number(value.trim());
  return null;
}

function formatOf(raw: Record<string, Json>): FigureFormat {
  const kind = typeof raw.format === "string" ? raw.format.toLowerCase() : "";
  const currency = typeof raw.currency === "string" ? raw.currency.trim().toUpperCase() : "";
  if ((kind === "money" || kind === "currency" || (kind === "" && currency)) && /^[A-Z]{3}$/.test(currency)) return { kind: "money", currency };
  if (kind === "percent" || kind === "percentage") return { kind: "percent" };
  return { kind: "number" };
}

/** Rows of a ranking, share or funnel: `rows` (or `steps`) of `{ label, value }`, or `labels` with the first series. */
function rowsOf(raw: Record<string, Json>): { label: string; value: number | null }[] {
  const listed = Array.isArray(raw.rows) ? raw.rows : Array.isArray(raw.steps) ? raw.steps : null;
  if (listed) {
    return listed
      .filter(isObject)
      .slice(0, LIMITS.rows)
      .map((row) => ({ label: text(row.label ?? row.name), value: figure(row.value) }))
      .filter((row) => row.label !== "");
  }
  const labels = Array.isArray(raw.labels) ? raw.labels.slice(0, LIMITS.rows).map((l) => text(l)) : [];
  const first = Array.isArray(raw.series) ? raw.series.find(isObject) : null;
  const values = first && Array.isArray(first.values ?? first.data) ? ((first.values ?? first.data) as Json[]) : Array.isArray(raw.values) ? raw.values : [];
  return labels.map((label, i) => ({ label, value: figure(values[i]) })).filter((row) => row.label !== "");
}

export function chartOf(raw: Json): ChartSpec | null {
  if (!isObject(raw)) return null;
  const asked = typeof raw.type === "string" ? raw.type.toLowerCase() : "bar";
  const type = asked === "pie" || asked === "donut" || asked === "doughnut" ? "share" : asked === "column" || asked === "columns" ? "bar" : asked === "horizontal" || asked === "hbar" ? "ranking" : asked;
  if (!(CHART_TYPES as readonly string[]).includes(type)) return null;
  const title = text(raw.title);
  const format = formatOf(raw);
  if (type === "progress") {
    const value = figure(raw.value);
    const target = figure(raw.target);
    if (value === null || target === null || target <= 0) return null;
    return { type, title, value, target, format };
  }
  if (type === "ranking" || type === "share" || type === "funnel") {
    const rows = rowsOf(raw);
    if (rows.length === 0 || rows.every((r) => r.value === null)) return null;
    return { type, title, rows, format };
  }
  const labels = Array.isArray(raw.labels) ? raw.labels.slice(0, LIMITS.labels).map((l) => text(l, 24)) : [];
  if (labels.length === 0) return null;
  const series = Array.isArray(raw.series)
    ? seriesValues(raw.series, labels.length)
    : Array.isArray(raw.values)
      ? [{ name: title || "1", values: labels.map((_, i) => figure((raw.values as Json[])[i])) }]
      : [];
  if (series.length === 0 || series.every((s) => s.values.every((v) => v === null))) return null;
  return { type: type as "line" | "area" | "bar" | "stacked", title, labels, series, format };
}

/** Each series' name and its values, one per label. */
function seriesValues(raw: Json[], count: number): ChartSeries[] {
  return raw
    .filter(isObject)
    .slice(0, LIMITS.series)
    .map((s, i) => {
      const values = Array.isArray(s.values) ? s.values : Array.isArray(s.data) ? s.data : [];
      return { name: text(s.name ?? s.label) || `${i + 1}`, values: Array.from({ length: count }, (_, j) => figure(values[j])) };
    });
}

export function statsOf(raw: Json): { title: string; tiles: StatTile[] } | null {
  const list = Array.isArray(raw) ? raw : isObject(raw) && Array.isArray(raw.tiles) ? raw.tiles : isObject(raw) && Array.isArray(raw.stats) ? raw.stats : null;
  if (!list) return null;
  const tiles = list
    .filter(isObject)
    .slice(0, LIMITS.tiles)
    .map((tile): StatTile => {
      const tone = typeof tile.tone === "string" ? tile.tone.toLowerCase() : "";
      return {
        label: text(tile.label ?? tile.name, 40),
        value: text(tile.value, 32),
        change: text(tile.change ?? tile.note, 60) || null,
        tone: tone === "good" || tone === "up" || tone === "positive" ? "good" : tone === "bad" || tone === "down" || tone === "negative" ? "bad" : "neutral",
      };
    })
    .filter((tile) => tile.label !== "" && tile.value !== "");
  if (tiles.length === 0) return null;
  return { title: isObject(raw) ? text(raw.title) : "", tiles };
}

export function diagramOf(raw: Json): DiagramSpec | null {
  if (!isObject(raw) || !Array.isArray(raw.nodes)) return null;
  const nodes: DiagramNode[] = [];
  const seen = new Set<string>();
  for (const node of raw.nodes.slice(0, LIMITS.nodes)) {
    const id = isObject(node) ? text(node.id, 40) : text(node, 40);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const label = isObject(node) ? text(node.label ?? node.text ?? node.id, 60) : id;
    nodes.push({ id, label: label || id, highlight: isObject(node) && node.highlight === true });
  }
  if (nodes.length === 0) return null;
  const edges = (Array.isArray(raw.edges) ? raw.edges : [])
    .filter(isObject)
    .slice(0, LIMITS.edges)
    .map((edge) => ({ from: text(edge.from, 40), to: text(edge.to, 40), label: text(edge.label, 32) || null }))
    .filter((edge) => seen.has(edge.from) && seen.has(edge.to) && edge.from !== edge.to);
  const direction = typeof raw.direction === "string" && /^(right|lr|left-right|horizontal)$/i.test(raw.direction) ? "right" : "down";
  return { title: text(raw.title), direction, nodes, edges };
}

// ---------------------------------------------------------------------------------------------------------------------
// Mermaid's flowchart, the part a model writes
// ---------------------------------------------------------------------------------------------------------------------

const NODE = /^([A-Za-z0-9_][\w-]*)\s*(?:\(\[(.*?)\]\)|\(\((.*?)\)\)|\[\[(.*?)\]\]|\[\((.*?)\)\]|\[(.*?)\]|\((.*?)\)|\{\{(.*?)\}\}|\{(.*?)\}|>(.*?)\])?/;
const ARROW = /^\s*(?:-->|---|==>|-\.->|--\s*([^-|>][^>]*?)\s*-->|==\s*([^=|>][^>]*?)\s*==>)\s*(?:\|([^|]*)\|)?\s*/;

/** A flowchart in Mermaid's words, as a diagram; null when it is not a flowchart or holds no box. */
export function mermaidDiagram(source: string): DiagramSpec | null {
  const lines = source
    .replace(/%%.*$/gm, "")
    .split(/\n|;/)
    .map((line) => line.trim())
    .filter(Boolean);
  const head = /^(?:flowchart|graph)\s*(TD|TB|BT|LR|RL)?\s*$/i.exec(lines[0] ?? "");
  if (!head) return null;
  const direction = head[1] && /^(LR|RL)$/i.test(head[1]) ? "right" : "down";
  const nodes = new Map<string, DiagramNode>();
  const edges: DiagramEdge[] = [];
  let title = "";
  const unquote = (s: string) => s.trim().replace(/^"(.*)"$/, "$1").replace(/<br\s*\/?>/gi, " ");
  const take = (line: string): { id: string; rest: string } | null => {
    const match = NODE.exec(line);
    if (!match) return null;
    const id = match[1];
    const label = match.slice(2).find((part) => part !== undefined);
    const known = nodes.get(id);
    if (!known && nodes.size < LIMITS.nodes) nodes.set(id, { id, label: text(label !== undefined ? unquote(label) : id, 60) || id, highlight: false });
    else if (known && label !== undefined) known.label = text(unquote(label), 60) || known.label;
    return { id, rest: line.slice(match[0].length) };
  };
  for (const line of lines.slice(1)) {
    if (/^title\s/i.test(line)) {
      title = text(line.slice(6));
      continue;
    }
    if (/^(?:style|classDef|class|linkStyle|click|direction|end)\b/.test(line)) continue;
    const sub = /^subgraph\b/.exec(line);
    if (sub) continue;
    let current = take(line);
    while (current) {
      const arrow = ARROW.exec(current.rest);
      if (!arrow) break;
      const next = take(current.rest.slice(arrow[0].length));
      if (!next) break;
      const label = [arrow[3], arrow[1], arrow[2]].find((part) => part !== undefined && part.trim() !== "");
      if (edges.length < LIMITS.edges && current.id !== next.id && nodes.has(current.id) && nodes.has(next.id)) {
        edges.push({ from: current.id, to: next.id, label: label ? text(unquote(label), 32) : null });
      }
      current = next;
    }
  }
  if (nodes.size === 0) return null;
  return { title, direction, nodes: [...nodes.values()], edges };
}

/** What a fenced block of an answer draws; a block with a visual language that does not read is a `problem`. */
export function visualOf(lang: string, source: string): Visual {
  const problem: Visual = { kind: "problem", source };
  if (lang === "mermaid" || (lang === "diagram" && /^\s*(?:flowchart|graph)\b/i.test(source))) {
    const diagram = mermaidDiagram(source);
    return diagram ? { kind: "diagram", diagram } : problem;
  }
  let raw: Json;
  try {
    raw = JSON.parse(source);
  } catch {
    return problem;
  }
  if (lang === "chart") {
    const chart = chartOf(raw);
    return chart ? { kind: "chart", chart } : problem;
  }
  if (lang === "stats") {
    const stats = statsOf(raw);
    return stats ? { kind: "stats", ...stats } : problem;
  }
  if (lang === "diagram") {
    const diagram = diagramOf(raw);
    return diagram ? { kind: "diagram", diagram } : problem;
  }
  return problem;
}

// ---------------------------------------------------------------------------------------------------------------------
// Figures as written
// ---------------------------------------------------------------------------------------------------------------------

/** A figure as the chart writes it, in the admin's locale; `short` for an axis (12.3K). A money figure is in whole units, as the tools wrote it. */
export function formatFigure(value: number, format: FigureFormat, locale: string, short = false): string {
  const compact = short && Math.abs(value) >= 10_000;
  try {
    if (format.kind === "money") {
      return new Intl.NumberFormat(locale, {
        style: "currency",
        currency: format.currency,
        ...(compact ? { notation: "compact", maximumFractionDigits: 1 } : Number.isInteger(value) ? { maximumFractionDigits: 0 } : {}),
      }).format(value);
    }
    if (format.kind === "percent") return `${new Intl.NumberFormat(locale, { maximumFractionDigits: short ? 0 : 1 }).format(value)} %`.replace(/^(.*) %$/, locale.startsWith("en") ? "$1%" : "$1 %");
    return new Intl.NumberFormat(locale, compact ? { notation: "compact", maximumFractionDigits: 1 } : { maximumFractionDigits: 2 }).format(value);
  } catch {
    return String(value);
  }
}

/** Each row's part of the rows' whole, in percent, for a share; the whole of the positive values (a negative has no share). */
export function sharesOf(values: readonly (number | null)[]): (number | null)[] {
  const whole = values.reduce<number>((sum, v) => sum + (v !== null && v > 0 ? v : 0), 0);
  return values.map((v) => (v === null || whole <= 0 || v < 0 ? null : (v / whole) * 100));
}

// ---------------------------------------------------------------------------------------------------------------------
// A diagram's boxes and arrows
// ---------------------------------------------------------------------------------------------------------------------

export type PlacedNode = DiagramNode & { x: number; y: number; w: number; h: number; lines: string[] };
export type PlacedEdge = { from: string; to: string; label: string | null; path: string; labelX: number; labelY: number; back: boolean };
export type DiagramLayout = { width: number; height: number; nodes: PlacedNode[]; edges: PlacedEdge[] };

const CHAR = 6.6;
const LINE = 16;
const PAD_X = 12;
const PAD_Y = 9;
const WRAP = 22;

/** A label in lines of at most `WRAP` characters, at most three (the last ending in … when cut). */
export function wrapLabel(label: string, width = WRAP): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of label.split(" ")) {
    const piece = word.length > width ? `${word.slice(0, width - 1)}…` : word;
    if (line && (line + " " + piece).length > width) {
      lines.push(line);
      line = piece;
    } else line = line ? `${line} ${piece}` : piece;
  }
  if (line) lines.push(line);
  if (lines.length > 3) return [...lines.slice(0, 2), `${lines[2].slice(0, width - 1)}…`];
  return lines.length ? lines : [""];
}

/**
 * Where each box and arrow of a diagram goes: boxes in ranks by their longest path from a start (an arrow back up a loop is drawn round the
 * side), each rank ordered by where its boxes' neighbours stand so arrows cross less, the ranks from top to bottom (`down`) or left to right.
 */
export function layoutDiagram(spec: DiagramSpec): DiagramLayout {
  const ids = spec.nodes.map((n) => n.id);
  const index = new Map(ids.map((id, i) => [id, i]));
  const out = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const e of spec.edges) out.get(e.from)?.push(e.to);

  // Arrows that close a loop, found by a walk from each box in order: they point back to a box still on the walk.
  const back = new Set<string>();
  const state = new Map<string, 1 | 2>();
  const visit = (id: string) => {
    state.set(id, 1);
    for (const to of out.get(id) ?? []) {
      const s = state.get(to);
      if (s === 1) back.add(`${id}→${to}`);
      else if (s === undefined) visit(to);
    }
    state.set(id, 2);
  };
  for (const id of ids) if (!state.has(id)) visit(id);
  const forward = spec.edges.filter((e) => !back.has(`${e.from}→${e.to}`));

  // Rank: the longest path of forward arrows to a box.
  const rank = new Map<string, number>(ids.map((id) => [id, 0]));
  const incoming = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const e of forward) incoming.set(e.to, (incoming.get(e.to) ?? 0) + 1);
  const queue = ids.filter((id) => incoming.get(id) === 0);
  while (queue.length) {
    const id = queue.shift() as string;
    for (const e of forward) {
      if (e.from !== id) continue;
      rank.set(e.to, Math.max(rank.get(e.to) ?? 0, (rank.get(id) ?? 0) + 1));
      const left = (incoming.get(e.to) ?? 0) - 1;
      incoming.set(e.to, left);
      if (left === 0) queue.push(e.to);
    }
  }
  const depth = Math.max(0, ...rank.values()) + 1;
  const ranks: string[][] = Array.from({ length: depth }, () => []);
  for (const id of ids) ranks[rank.get(id) ?? 0].push(id);

  // Order within a rank: the mean place of the boxes it is joined to in the rank before (then after), a few sweeps.
  const place = new Map<string, number>();
  const setPlaces = () => ranks.forEach((r) => r.forEach((id, i) => place.set(id, i)));
  setPlaces();
  const mean = (id: string, up: boolean) => {
    const near = forward.filter((e) => (up ? e.to === id : e.from === id)).map((e) => place.get(up ? e.from : e.to) as number);
    return near.length ? near.reduce((a, b) => a + b, 0) / near.length : (place.get(id) as number);
  };
  for (let sweep = 0; sweep < 4; sweep++) {
    const up = sweep % 2 === 0;
    const order = up ? ranks.slice(1) : ranks.slice(0, -1).reverse();
    for (const r of order) {
      const keyed = r.map((id) => ({ id, key: mean(id, up), was: place.get(id) as number }));
      keyed.sort((a, b) => a.key - b.key || a.was - b.was || (index.get(a.id) as number) - (index.get(b.id) as number));
      r.splice(0, r.length, ...keyed.map((k) => k.id));
      setPlaces();
    }
  }

  const byId = new Map(spec.nodes.map((n) => [n.id, n]));
  const sized = new Map<string, { w: number; h: number; lines: string[] }>();
  for (const n of spec.nodes) {
    const lines = wrapLabel(n.label);
    sized.set(n.id, { lines, w: Math.max(72, Math.round(Math.max(...lines.map((l) => l.length)) * CHAR + PAD_X * 2)), h: lines.length * LINE + PAD_Y * 2 });
  }
  const labelled = spec.edges.some((e) => e.label);
  const margin = 8;
  const placed = new Map<string, PlacedNode>();
  const down = spec.direction === "down";
  const gapAlong = labelled ? 56 : 40;
  const gapAcross = down ? 20 : 14;

  // Each rank's extent across (a row's width going down, a column's height going right) and along (its tallest or widest box).
  const across = (id: string) => (down ? sized.get(id)!.w : sized.get(id)!.h);
  const along = (id: string) => (down ? sized.get(id)!.h : sized.get(id)!.w);
  const spans = ranks.map((r) => r.reduce((sum, id) => sum + across(id), 0) + gapAcross * Math.max(0, r.length - 1));
  const widest = Math.max(...spans);
  let at = margin;
  for (const r of ranks) {
    const thick = Math.max(...r.map(along));
    let cross = margin + (widest - spans[ranks.indexOf(r)]) / 2;
    for (const id of r) {
      const { w, h, lines } = sized.get(id)!;
      const node = byId.get(id)!;
      const x = down ? cross : at + (thick - w) / 2;
      const y = down ? at + (thick - h) / 2 : cross;
      placed.set(id, { ...node, x, y, w, h, lines });
      cross += across(id) + gapAcross;
    }
    at += thick + gapAlong;
  }
  const alongEnd = at - gapAlong + margin;
  const loopRoom = back.size > 0 ? 40 : 0;
  const width = Math.ceil(down ? widest + margin * 2 + loopRoom : alongEnd);
  const height = Math.ceil(down ? alongEnd : widest + margin * 2 + loopRoom);

  const edges: PlacedEdge[] = spec.edges.map((e) => {
    const a = placed.get(e.from)!;
    const b = placed.get(e.to)!;
    const isBack = back.has(`${e.from}→${e.to}`);
    let p: [number, number, number, number, number, number, number, number];
    if (isBack) {
      // Round the side: right of the diagram going down, under it going right.
      if (down) {
        const out = width - margin - loopRoom / 2;
        p = [a.x + a.w, a.y + a.h / 2, out, a.y + a.h / 2, out, b.y + b.h / 2, b.x + b.w, b.y + b.h / 2];
      } else {
        const out = height - margin - loopRoom / 2;
        p = [a.x + a.w / 2, a.y + a.h, a.x + a.w / 2, out, b.x + b.w / 2, out, b.x + b.w / 2, b.y + b.h];
      }
    } else if (down) {
      const x1 = a.x + a.w / 2;
      const y1 = a.y + a.h;
      const x2 = b.x + b.w / 2;
      const y2 = b.y;
      const bend = Math.max(16, (y2 - y1) / 2);
      p = [x1, y1, x1, y1 + bend, x2, y2 - bend, x2, y2];
    } else {
      const x1 = a.x + a.w;
      const y1 = a.y + a.h / 2;
      const x2 = b.x;
      const y2 = b.y + b.h / 2;
      const bend = Math.max(16, (x2 - x1) / 2);
      p = [x1, y1, x1 + bend, y1, x2 - bend, y2, x2, y2];
    }
    const r = (n: number) => Math.round(n * 10) / 10;
    const [x0, y0, c1x, c1y, c2x, c2y, x3, y3] = p.map(r);
    return {
      from: e.from,
      to: e.to,
      label: e.label,
      back: isBack,
      path: `M${x0} ${y0} C${c1x} ${c1y} ${c2x} ${c2y} ${x3} ${y3}`,
      // The middle of the curve: (P0 + 3·P1 + 3·P2 + P3) / 8.
      labelX: r((x0 + 3 * c1x + 3 * c2x + x3) / 8),
      labelY: r((y0 + 3 * c1y + 3 * c2y + y3) / 8),
    };
  });
  return { width, height, nodes: ids.map((id) => placed.get(id)!), edges };
}

// ---------------------------------------------------------------------------------------------------------------------
// In words
// ---------------------------------------------------------------------------------------------------------------------

export type VisualWords = { chart: string; diagram: string };

/** A picture in words, for a screen reader and wherever the answer is read rather than seen. */
export function visualText(visual: Visual, words: VisualWords, locale: string): string {
  switch (visual.kind) {
    case "chart": {
      const c = visual.chart;
      const f = (v: number | null) => (v === null ? "–" : formatFigure(v, c.format, locale));
      const head = c.title ? `${words.chart}: ${c.title}.` : `${words.chart}.`;
      if (c.type === "progress") return `${head} ${f(c.value)} / ${f(c.target)}.`;
      if ("rows" in c) return `${head} ${c.rows.map((r) => `${r.label}: ${f(r.value)}`).join("; ")}.`;
      return `${head} ${c.series.map((s) => `${c.series.length > 1 ? `${s.name}: ` : ""}${c.labels.map((l, i) => `${l} ${f(s.values[i])}`).join(", ")}`).join("; ")}.`;
    }
    case "stats":
      return visual.tiles.map((t) => `${t.label}: ${t.value}${t.change ? ` (${t.change})` : ""}`).join(". ") + ".";
    case "diagram": {
      const d = visual.diagram;
      const name = new Map(d.nodes.map((n) => [n.id, n.label]));
      const steps = d.edges.length ? d.edges.map((e) => `${name.get(e.from)} → ${name.get(e.to)}${e.label ? ` (${e.label})` : ""}`) : d.nodes.map((n) => n.label);
      return `${d.title ? `${words.diagram}: ${d.title}.` : `${words.diagram}.`} ${steps.join("; ")}.`;
    }
    case "problem":
      return "";
  }
}
