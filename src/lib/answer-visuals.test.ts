import { describe, expect, it } from "vitest";

import { answerPlainText, parseAnswer } from "./answer-text";
import { formatFigure, layoutDiagram, mermaidDiagram, sharesOf, visualOf, wrapLabel } from "./answer-visuals";

const words = { chart: "Chart", diagram: "Diagram" };

describe("the AI manager's answer as formatted text (D1012)", () => {
  it("reads a chat's Markdown: a line's end is a break, lists, bold and links to the admin", () => {
    const doc = parseAnswer("**Payments are in test mode.**\nSwitch it on at [Payments](/admin/kaizenaflow/settings/payments).\n\n- one\n- two");
    expect(doc.blocks[0].type).toBe("paragraph");
    const para = doc.blocks[0] as Extract<(typeof doc.blocks)[number], { type: "paragraph" }>;
    expect(para.children.map((c) => c.type)).toEqual(["strong", "break", "text", "link", "text"]);
    expect(doc.blocks[1]).toMatchObject({ type: "list", ordered: false });
  });

  it("never keeps HTML as markup: it stays the characters typed", () => {
    const doc = parseAnswer("<script>alert(1)</script> and <b>bold</b>");
    const para = doc.blocks[0] as Extract<(typeof doc.blocks)[number], { type: "paragraph" }>;
    expect(para.children).toEqual([{ type: "text", value: "<script>alert(1)</script> and <b>bold</b>" }]);
  });

  it("refuses a javascript: link and keeps its words", () => {
    const doc = parseAnswer("[click](javascript:alert(1))");
    const para = doc.blocks[0] as Extract<(typeof doc.blocks)[number], { type: "paragraph" }>;
    expect(para.children.some((c) => c.type === "link")).toBe(false);
  });

  it("reads a fence's picture with a mark after its name, as a model may write it", () => {
    expect(answerPlainText('```Stats,\n[{"label":"Orders","value":"3"}]\n```', words, "en-GB")).toBe("Orders: 3.");
    expect(answerPlainText("```js\nlet a = 1\n```", words, "en-GB")).toBe("let a = 1");
  });

  it("marks a fence still being written as open", () => {
    const doc = parseAnswer('Here:\n```chart\n{"type":"bar"');
    expect(doc.blocks[1]).toMatchObject({ type: "code", lang: "chart", open: true });
  });

  it("says an answer in plain words, a chart by its figures", () => {
    const text = 'Sales:\n```chart\n{"type":"bar","title":"Orders","labels":["Mon","Tue"],"series":[{"name":"Orders","values":[3,5]}]}\n```\n- **one**';
    expect(answerPlainText(text, words, "en-GB")).toBe("Sales:\nChart: Orders. Mon 3, Tue 5.\none");
  });
});

describe("charts", () => {
  it("reads a line chart with money, gaps as null and series cut at six", () => {
    const v = visualOf("chart", JSON.stringify({ type: "line", title: "Revenue", labels: ["W1", "W2", "W3"], series: [{ name: "Revenue", values: [10.5, null, "12"] }], format: "money", currency: "eur" }));
    expect(v).toEqual({ kind: "chart", chart: { type: "line", title: "Revenue", labels: ["W1", "W2", "W3"], series: [{ name: "Revenue", values: [10.5, null, 12] }], format: { kind: "money", currency: "EUR" } } });
  });

  it("draws a pie as a share, from labels or rows", () => {
    const a = visualOf("chart", JSON.stringify({ type: "pie", labels: ["NO", "SE"], series: [{ values: [3, 1] }] }));
    const b = visualOf("chart", JSON.stringify({ type: "share", rows: [{ label: "NO", value: 3 }, { label: "SE", value: 1 }] }));
    expect(a).toEqual(b);
    expect(a).toMatchObject({ kind: "chart", chart: { type: "share", rows: [{ label: "NO", value: 3 }, { label: "SE", value: 1 }] } });
  });

  it("works out shares in code, without negatives", () => {
    expect(sharesOf([3, 1, null, -2])).toEqual([75, 25, null, null]);
    expect(sharesOf([0, 0])).toEqual([null, null]);
  });

  it("reads progress toward a target and refuses one without a target", () => {
    expect(visualOf("chart", '{"type":"progress","value":40,"target":100}')).toMatchObject({ kind: "chart", chart: { type: "progress", value: 40, target: 100 } });
    expect(visualOf("chart", '{"type":"progress","value":40}')).toMatchObject({ kind: "problem" });
  });

  it("is a problem when the block does not read, never a throw", () => {
    expect(visualOf("chart", "{not json").kind).toBe("problem");
    expect(visualOf("chart", '{"type":"radar","labels":["a"],"series":[{"values":[1]}]}').kind).toBe("problem");
    expect(visualOf("chart", '{"type":"bar","labels":["a"],"series":[{"values":["x"]}]}').kind).toBe("problem");
  });

  it("writes figures in the admin's locale", () => {
    expect(formatFigure(1234.5, { kind: "money", currency: "EUR" }, "en-GB")).toBe("€1,234.50");
    expect(formatFigure(1200, { kind: "money", currency: "NOK" }, "nb-NO")).toMatch(/^1\s200\skr$/);
    expect(formatFigure(12.5, { kind: "percent" }, "en-GB")).toBe("12.5%");
    expect(formatFigure(12_300, { kind: "number" }, "en-GB", true)).toMatch(/^12\.3k$/i);
  });
});

describe("figure tiles", () => {
  it("keeps the figures as text and reads the tone", () => {
    expect(visualOf("stats", JSON.stringify([{ label: "Revenue", value: "€12,400", change: "+12%", tone: "up" }, { label: "Orders", value: 31 }, { label: "" }]))).toEqual({
      kind: "stats",
      title: "",
      tiles: [
        { label: "Revenue", value: "€12,400", change: "+12%", tone: "good" },
        { label: "Orders", value: "31", change: null, tone: "neutral" },
      ],
    });
  });
});

describe("diagrams", () => {
  it("reads nodes and edges, dropping edges to unknown boxes", () => {
    const v = visualOf("diagram", JSON.stringify({ title: "Order", nodes: [{ id: "a", label: "Paid" }, { id: "b", label: "Shipped", highlight: true }], edges: [{ from: "a", to: "b" }, { from: "a", to: "z" }] }));
    expect(v).toEqual({
      kind: "diagram",
      diagram: { title: "Order", direction: "down", nodes: [{ id: "a", label: "Paid", highlight: false }, { id: "b", label: "Shipped", highlight: true }], edges: [{ from: "a", to: "b", label: null }] },
    });
  });

  it("reads Mermaid's flowchart: shapes, chains, labels and loops", () => {
    const d = mermaidDiagram('flowchart LR\n  A[Paid] -->|packs| B(Packed) --> C{"Shipped?"}\n  C -- no --> B\n  %% a comment\n  style A fill:#f00');
    expect(d).toEqual({
      title: "",
      direction: "right",
      nodes: [
        { id: "A", label: "Paid", highlight: false },
        { id: "B", label: "Packed", highlight: false },
        { id: "C", label: "Shipped?", highlight: false },
      ],
      edges: [
        { from: "A", to: "B", label: "packs" },
        { from: "B", to: "C", label: null },
        { from: "C", to: "B", label: "no" },
      ],
    });
    expect(mermaidDiagram("sequenceDiagram\nA->>B: hi")).toBeNull();
  });

  it("lays boxes out in ranks, a loop drawn round the side, nothing overlapping", () => {
    const d = mermaidDiagram("graph TD\nA[Start] --> B[Two]\nA --> C[Three]\nB --> D[End]\nC --> D\nD --> A") as NonNullable<ReturnType<typeof mermaidDiagram>>;
    const layout = layoutDiagram(d);
    const at = Object.fromEntries(layout.nodes.map((n) => [n.id, n]));
    expect(at.A.y).toBeLessThan(at.B.y);
    expect(at.B.y).toBe(at.C.y);
    expect(at.D.y).toBeGreaterThan(at.B.y);
    expect(layout.edges.filter((e) => e.back).map((e) => `${e.from}${e.to}`)).toEqual(["DA"]);
    for (const a of layout.nodes)
      for (const b of layout.nodes)
        if (a !== b) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
    for (const n of layout.nodes) {
      expect(n.x + n.w).toBeLessThanOrEqual(layout.width);
      expect(n.y + n.h).toBeLessThanOrEqual(layout.height);
    }
  });

  it("wraps a long label in at most three lines", () => {
    expect(wrapLabel("Customer pays at checkout with card")).toEqual(["Customer pays at", "checkout with card"]);
    expect(wrapLabel("a b c d e f g h i j k l m n o p q r s t u v w x y z a b c d e f g h i j k l m n o p").length).toBe(3);
  });

  it("says a diagram by its arrows", () => {
    expect(answerPlainText("```mermaid\nflowchart TD\nA[Paid] --> B[Shipped]\n```", words, "en-GB")).toBe("Diagram. Paid → Shipped.");
  });
});
