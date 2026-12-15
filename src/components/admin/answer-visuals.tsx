"use client";

import { useId, useState, type ReactNode } from "react";

import type { AnswerMessages } from "@/lib/admin-messages/answer.en";
import { formatFigure, layoutDiagram, sharesOf, type ChartSpec, type DiagramSpec, type StatTile, type Visual } from "@/lib/answer-visuals";

import { areaPath, barPath, funnelSteps, linearScale, linePath, niceTicks, sharePct, sparseIndices, truncateLabel } from "./analytics/chart-math";
import { useAdminText } from "./admin-text";

/**
 * The AI manager's pictures in its answers (D1012): charts, figure tiles and diagrams, read and checked by `src/lib/answer-visuals.ts`, drawn
 * here as inline SVG and plain HTML, sized to the panel. Colours are the admin's chart tokens (`--chart-1…6`, `--chart-grid/axis`,
 * `--chart-good/bad/warn`), the same as the analytics pages', so they follow light and dark and the scheme; nothing is only colour (a
 * legend for two series or more, a tile's change written out beside its arrow, each chart's figures in a table behind *Data table*, and every
 * mark's figure in its tooltip). It draws what the answer gave and works out only scales and shares.
 */

type Words = AnswerMessages;

/** The pictures' words, handed with the chat's start call (`assistantAnswer`, D1012). */
export const useAnswerWords = (): AnswerMessages => useAdminText("assistantAnswer");

const SERIES = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)"];
const color = (i: number) => SERIES[i] ?? "var(--chart-compare)";

const W = 480;

function Figure({ title, label, children, table, words }: { title: string; label: string; children: ReactNode; table?: { head: string[]; rows: string[][] }; words: Words }) {
  return (
    <figure className="my-2 w-full rounded-panel border border-line bg-card p-3" data-answer-visual>
      {title ? <figcaption className="mb-2 text-sm font-medium text-ink">{title}</figcaption> : null}
      <div aria-label={label}>{children}</div>
      {table ? <DataTable caption={title || label} head={table.head} rows={table.rows} words={words} /> : null}
    </figure>
  );
}

/** A table of an answer: a Markdown table, or the figures behind a chart (first column left, the others right, as figures). */
export function AnswerTable({ caption, head, rows, align, className = "" }: { caption?: string; head: ReactNode[]; rows: ReactNode[][]; align?: ("left" | "center" | "right" | null)[]; className?: string }) {
  const side = (c: number) => (align ? (align[c] ?? "left") : c === 0 ? "left" : "right");
  return (
    <div tabIndex={0} className={`overflow-auto rounded-md border border-line bg-card ${className}`}>
      <table className="w-full border-collapse">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr className="border-b border-line">
            {head.map((h, c) => (
              <th key={c} scope="col" className="sticky top-0 bg-card px-2.5 py-1.5 align-bottom font-medium whitespace-nowrap" style={{ textAlign: side(c) }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-line last:border-b-0">
              {r.map((cell, c) => (
                <td key={c} className="px-2.5 py-1.5 align-top tabular-nums" style={{ textAlign: side(c) }}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DataTable({ caption, head, rows, words }: { caption: string; head: string[]; rows: string[][]; words: Words }) {
  return (
    <details className="mt-2 text-xs">
      <summary className="inline-block cursor-pointer text-muted hover:text-ink">{words.dataTable}</summary>
      <AnswerTable caption={caption} head={head} rows={rows} className="mt-1 max-h-64" />
    </details>
  );
}

function Legend({ names }: { names: string[] }) {
  if (names.length < 2) return null;
  return (
    <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {names.map((name, i) => (
        <li key={i} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-[3px] w-4 rounded-sm" style={{ background: color(i) }} />
          {name}
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Charts
// ---------------------------------------------------------------------------------------------------------------------

function Svg({ label, description, height, children }: { label: string; description: string; height: number; children: ReactNode }) {
  const descId = useId();
  return (
    <div className="overflow-x-auto">
      <svg role="img" aria-label={label} aria-describedby={descId} viewBox={`0 0 ${W} ${height}`} className="block h-auto w-full min-w-[260px] text-[11px]" fontFamily="inherit">
        <desc id={descId}>{description}</desc>
        {children}
      </svg>
    </div>
  );
}

/** Lines, areas and columns over the same labels, on one axis from zero. */
function AxisChart({ chart, locale, words }: { chart: Extract<ChartSpec, { labels: string[] }>; locale: string; words: Words }) {
  const f = (v: number) => formatFigure(v, chart.format, locale);
  const short = (v: number) => formatFigure(v, chart.format, locale, true);
  const stacked = chart.type === "stacked";
  const n = chart.labels.length;
  const values = chart.series.flatMap((s) => s.values).filter((v): v is number => v !== null);
  let lo = Math.min(0, ...values);
  let hi = Math.max(0, ...values);
  if (stacked) {
    const sums = chart.labels.map((_, i) => chart.series.reduce((sum, s) => [sum[0] + Math.min(0, s.values[i] ?? 0), sum[1] + Math.max(0, s.values[i] ?? 0)], [0, 0]));
    lo = Math.min(0, ...sums.map((s) => s[0]));
    hi = Math.max(0, ...sums.map((s) => s[1]));
  }
  const ticks = niceTicks(lo, hi, { target: 5, includeZero: true });
  const tickLabels = ticks.ticks.map(short);
  const height = 210;
  const top = 10;
  const bottom = height - 24;
  const left = Math.min(90, Math.max(30, 10 + Math.max(...tickLabels.map((l) => l.length)) * 6.2));
  const right = W - 8;
  const y = linearScale([ticks.min, ticks.max], [bottom, top]);
  const line = chart.type === "line" || chart.type === "area";
  const band = (right - left) / Math.max(1, n);
  const x = (i: number) => (line ? (n === 1 ? (left + right) / 2 : left + (i * (right - left)) / (n - 1)) : left + band * (i + 0.5));
  const shown = sparseIndices(n, line ? 6 : Math.max(2, Math.floor((right - left) / 44)));
  const zero = y(0);
  const description = chart.series.map((s) => `${s.name}: ${chart.labels.map((l, i) => `${l} ${s.values[i] === null ? "–" : f(s.values[i] as number)}`).join(", ")}`).join("; ");
  const marks: ReactNode[] = [];
  if (line) {
    chart.series.forEach((s, si) => {
      const points = s.values.map((v, i) => (v === null ? null : { x: x(i), y: y(v) }));
      if (chart.type === "area" && chart.series.length === 1) marks.push(<path key={`a${si}`} d={areaPath(points, zero)} fill={color(si)} opacity={0.14} />);
      marks.push(<path key={`l${si}`} d={linePath(points)} fill="none" stroke={color(si)} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />);
      points.forEach((p, i) => {
        if (!p) return;
        marks.push(
          <g key={`p${si}-${i}`}>
            {n <= 31 ? <circle cx={p.x} cy={p.y} r={3} fill={color(si)} stroke="var(--card)" strokeWidth={1.5} /> : null}
            {/* A wider target than the mark, for the tooltip. */}
            <circle cx={p.x} cy={p.y} r={10} fill="transparent">
              <title>{`${chart.labels[i]} · ${chart.series.length > 1 ? `${s.name}: ` : ""}${f(s.values[i] as number)}`}</title>
            </circle>
          </g>,
        );
      });
    });
  } else {
    const k = chart.series.length;
    const groupWidth = Math.min(band * 0.72, 64);
    const width = stacked ? groupWidth : Math.max(2, groupWidth / k - (k > 1 ? 2 : 0));
    chart.labels.forEach((label, i) => {
      let up = 0;
      let downSum = 0;
      chart.series.forEach((s, si) => {
        const v = s.values[i];
        if (v === null) return;
        const bx = stacked ? x(i) - groupWidth / 2 : x(i) - groupWidth / 2 + si * (width + (k > 1 ? 2 : 0));
        let from = 0;
        let to = v;
        if (stacked) {
          from = v >= 0 ? up : downSum;
          to = from + v;
          if (v >= 0) up = to;
          else downSum = to;
        }
        // Stacked segments: square ends but the top one, with a 2px gap of the card between them.
        const last = !stacked || chart.series.slice(si + 1).every((t) => (t.values[i] ?? 0) === 0 || Math.sign(t.values[i] ?? 0) !== Math.sign(v));
        const d = barPath(bx, y(from) + (stacked && from !== 0 ? (v >= 0 ? -1 : 1) : 0), y(to), width, last ? 4 : 0);
        if (!d) return;
        marks.push(
          <path key={`b${si}-${i}`} d={d} fill={color(si)}>
            <title>{`${label} · ${k > 1 ? `${s.name}: ` : ""}${f(v)}`}</title>
          </path>,
        );
      });
    });
  }
  const table = {
    head: [" ", ...chart.series.map((s) => s.name)],
    rows: chart.labels.map((l, i) => [l, ...chart.series.map((s) => (s.values[i] === null ? "–" : f(s.values[i] as number)))]),
  };
  return (
    <Figure title={chart.title} label={chart.title || words.chart} table={table} words={words}>
      <Legend names={chart.series.map((s) => s.name)} />
      <Svg label={chart.title || words.chart} description={description} height={height}>
        {ticks.ticks.map((t, i) => (
          <g key={t}>
            <line x1={left} x2={right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--chart-axis)" : "var(--chart-grid)"} strokeWidth={1} />
            <text x={left - 6} y={y(t)} dy=".32em" textAnchor="end" fill="var(--muted)">
              {tickLabels[i]}
            </text>
          </g>
        ))}
        {marks}
        <g fill="var(--muted)">
          {shown.map((i) => (
            <text key={i} x={x(i)} y={height - 8} textAnchor={line && i === n - 1 && n > 1 ? "end" : line && i === 0 && n > 1 ? "start" : "middle"}>
              {truncateLabel(chart.labels[i], line ? 12 : Math.max(4, Math.floor(band / 6.5)))}
            </text>
          ))}
        </g>
      </Svg>
    </Figure>
  );
}

/** A ranked list of bars, a share of a whole (a pie's figures, easier to compare as bars) or a funnel's steps, in plain HTML. */
function RowsChart({ chart, locale, words }: { chart: Extract<ChartSpec, { rows: unknown }>; locale: string; words: Words }) {
  const f = (v: number | null) => (v === null ? "–" : formatFigure(v, chart.format, locale));
  const pct = (v: number) => formatFigure(v, { kind: "percent" }, locale);
  const values = chart.rows.map((r) => r.value);
  const shares = chart.type === "share" ? sharesOf(values) : null;
  const steps = chart.type === "funnel" ? funnelSteps(values) : null;
  const top = Math.max(0, ...values.map((v) => Math.abs(v ?? 0)));
  return (
    <Figure title={chart.title} label={chart.title || words.chart} words={words}>
      <ol className="flex flex-col gap-2 text-sm">
        {chart.rows.map((row, i) => {
          const share = shares?.[i] ?? null;
          // A share's bar is its part of the whole; a ranking's and a funnel's are against the largest.
          const width = shares ? (share ?? 0) : steps ? (steps[i].widthPct ?? 0) : sharePct(Math.abs(row.value ?? 0), top);
          // A funnel's step as its part of the first step; a share as its part of the whole.
          const note = steps && i > 0 && steps[i].overall !== null ? pct((steps[i].overall as number) * 100) : share !== null ? pct(share) : null;
          return (
            <li key={i} className="flex flex-col gap-1" title={`${row.label}: ${f(row.value)}${note ? ` (${note})` : ""}`}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate">{row.label}</span>
                <span className="shrink-0 tabular-nums">
                  <span className="font-medium">{f(row.value)}</span>
                  {note ? <span className="ml-1.5 text-xs text-muted">{note}</span> : null}
                </span>
              </div>
              <div aria-hidden="true" className="h-2 rounded-full bg-(--chart-seq-0)">
                <div className="h-full rounded-full" style={{ width: `${Math.max(width, row.value ? 1.5 : 0)}%`, background: (row.value ?? 0) < 0 ? "var(--chart-bad)" : chart.type === "share" ? color(i) : "var(--chart-1)" }} />
              </div>
            </li>
          );
        })}
      </ol>
    </Figure>
  );
}

function ProgressChart({ chart, locale, words }: { chart: Extract<ChartSpec, { type: "progress" }>; locale: string; words: Words }) {
  const f = (v: number) => formatFigure(v, chart.format, locale);
  const share = formatFigure((chart.value / chart.target) * 100, { kind: "percent" }, locale);
  const text = `${f(chart.value)} / ${f(chart.target)} (${share})`;
  return (
    <Figure title={chart.title} label={chart.title || words.chart} words={words}>
      <p className="mb-1.5 text-sm">
        <span className="font-medium tabular-nums">{f(chart.value)}</span> <span className="text-muted tabular-nums">{`/ ${f(chart.target)} · ${share}`}</span>
      </p>
      <div role="meter" aria-label={chart.title || words.chart} aria-valuemin={0} aria-valuemax={chart.target} aria-valuenow={Math.min(Math.max(chart.value, 0), chart.target)} aria-valuetext={text} className="relative h-2.5 rounded-full bg-(--chart-seq-0)">
        <div className="h-full rounded-full bg-(--chart-1)" style={{ width: `${sharePct(chart.value, chart.target)}%` }} />
      </div>
    </Figure>
  );
}

function ChartView({ chart, locale, words }: { chart: ChartSpec; locale: string; words: Words }) {
  if (chart.type === "progress") return <ProgressChart chart={chart} locale={locale} words={words} />;
  if ("rows" in chart) return <RowsChart chart={chart} locale={locale} words={words} />;
  return <AxisChart chart={chart} locale={locale} words={words} />;
}

// ---------------------------------------------------------------------------------------------------------------------
// Figure tiles
// ---------------------------------------------------------------------------------------------------------------------

const TONE = { good: "text-(--chart-good)", bad: "text-(--chart-bad)", neutral: "text-muted" } as const;

function StatsView({ title, tiles }: { title: string; tiles: StatTile[] }) {
  return (
    <div className="my-2 w-full" data-answer-visual="stats">
      {title ? <p className="mb-1.5 text-sm font-medium">{title}</p> : null}
      <dl className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
        {tiles.map((tile, i) => (
          <div key={i} className="flex flex-col gap-0.5 rounded-panel border border-line bg-card px-3 py-2">
            <dt className="text-xs text-muted">{tile.label}</dt>
            <dd className="text-lg font-medium tabular-nums leading-tight">{tile.value}</dd>
            {tile.change ? (
              <dd className={`text-xs font-medium ${TONE[tile.tone]}`}>
                {tile.tone !== "neutral" ? (
                  <span aria-hidden="true">{tile.tone === "good" ? "▲ " : "▼ "}</span>
                ) : null}
                {tile.change}
              </dd>
            ) : null}
          </div>
        ))}
      </dl>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Diagrams
// ---------------------------------------------------------------------------------------------------------------------

function DiagramView({ diagram, words }: { diagram: DiagramSpec; words: Words }) {
  const layout = layoutDiagram(diagram);
  const marker = useId().replace(/:/g, "");
  const name = new Map(diagram.nodes.map((n) => [n.id, n.label]));
  const descId = useId();
  return (
    <Figure title={diagram.title} label={diagram.title || words.diagram} words={words}>
      <div className="overflow-x-auto">
        <svg
          role="img"
          aria-label={diagram.title || words.diagram}
          aria-describedby={descId}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="mx-auto block h-auto text-[12px]"
          style={{ width: "100%", maxWidth: layout.width, minWidth: Math.min(layout.width, 260) }}
          fontFamily="inherit"
        >
          <desc id={descId}>{diagram.edges.map((e) => `${name.get(e.from)} → ${name.get(e.to)}${e.label ? ` (${e.label})` : ""}`).join("; ") || diagram.nodes.map((n) => n.label).join("; ")}</desc>
          <defs>
            <marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 1 L9 5 L0 9 Z" fill="var(--muted)" />
            </marker>
          </defs>
          {layout.edges.map((e, i) => (
            <path key={i} d={e.path} fill="none" stroke="var(--muted)" strokeWidth={1.5} strokeDasharray={e.back ? "4 3" : undefined} markerEnd={`url(#${marker})`} />
          ))}
          {layout.edges.map((e, i) =>
            e.label ? (
              <g key={`l${i}`}>
                <rect x={e.labelX - (e.label.length * 6.2) / 2 - 5} y={e.labelY - 9} width={e.label.length * 6.2 + 10} height={18} rx={9} fill="var(--card)" stroke="var(--line)" />
                <text x={e.labelX} y={e.labelY} dy=".32em" textAnchor="middle" fill="var(--muted)" fontSize={11}>
                  {e.label}
                </text>
              </g>
            ) : null,
          )}
          {layout.nodes.map((n) => (
            <g key={n.id}>
              <rect x={n.x} y={n.y} width={n.w} height={n.h} rx={8} fill={n.highlight ? "color-mix(in srgb, var(--brand) 14%, var(--card))" : "var(--card)"} stroke={n.highlight ? "var(--brand)" : "var(--edge)"} strokeWidth={n.highlight ? 2 : 1} />
              <text x={n.x + n.w / 2} y={n.y + n.h / 2 - ((n.lines.length - 1) * 16) / 2} dy=".34em" textAnchor="middle" fill="var(--ink)" fontWeight={n.highlight ? 500 : 400}>
                {n.lines.map((line, i) => (
                  <tspan key={i} x={n.x + n.w / 2} dy={i === 0 ? ".34em" : 16}>
                    {line}
                  </tspan>
                ))}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </Figure>
  );
}

// ---------------------------------------------------------------------------------------------------------------------

function NotDrawn({ source, words }: { source: string; words: Words }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="my-2 rounded-panel border border-dashed border-line px-3 py-2 text-xs text-muted" data-answer-visual="problem">
      <p>
        {words.notDrawn}{" "}
        <button type="button" className="underline hover:text-ink" aria-expanded={open} onClick={() => setOpen(!open)}>
          {words.showSource}
        </button>
      </p>
      {open ? <pre className="mt-2 overflow-x-auto font-mono whitespace-pre-wrap">{source}</pre> : null}
    </div>
  );
}

/** One picture of an answer; while its block is still being written, a quiet placeholder. */
export function AnswerVisual({ visual, locale, writing = false }: { visual: Visual | null; locale: string; writing?: boolean }) {
  const words = useAnswerWords();
  if (writing || visual === null) {
    return (
      <div className="my-2 flex h-24 items-center justify-center rounded-panel border border-dashed border-line text-xs text-muted motion-safe:animate-pulse" role="status">
        {words.drawing}
      </div>
    );
  }
  switch (visual.kind) {
    case "chart":
      return <ChartView chart={visual.chart} locale={locale} words={words} />;
    case "stats":
      return <StatsView title={visual.title} tiles={visual.tiles} />;
    case "diagram":
      return <DiagramView diagram={visual.diagram} words={words} />;
    case "problem":
      return <NotDrawn source={visual.source} words={words} />;
  }
}
