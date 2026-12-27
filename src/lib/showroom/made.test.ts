import { describe, expect, it } from "vitest";

import names from "@/data/product-taxonomy/names-en.json";
import structure from "@/data/product-taxonomy/structure.json";

import { madeOf, TAXONOMY, type Told } from "./made";

const told = (title: string, words = "", more: Partial<Told> = {}): Told => ({ title, words, category: null, attributes: {}, ...more });
const one = (...given: Parameters<typeof told>) => madeOf([told(...given)])[0];

describe("what a product says of how its work is made (D1080)", () => {
  it("is read from the taxonomy by its own numbers, each of which is what it is taken for", () => {
    const { c, a, v } = names as unknown as Record<"c" | "a" | "v", Record<string, string>>;
    const { paintings, posters, sheets, ...attributes } = TAXONOMY;
    expect([paintings, posters, ...sheets].map((id) => c[id])).toEqual(["Paintings", "Posters", "Posters", "Prints", "Photographs"]);
    const named = Object.fromEntries(Object.values(attributes).map(({ id, ...values }) => [a[id], Object.fromEntries(Object.entries(values).map(([key, numbers]) => [key, (numbers as readonly number[]).map((n) => v[n]).join(", ")]))]));
    expect(named).toEqual({
      Material: { canvas: "Canvas, Linen", paper: "Paper", board: "Medium density fiberboard (MDF), Plywood, Wood, Cardboard" },
      "Painting medium": {
        thin: "Charcoal, Gouache, Graphite, Ink, Marker, Pastel, Sumi-e, Watercolor",
        thick: "Acrylic, Alkyd, Casein, Egg tempera, Enamel, Encaustic, Oil, Spray paint, Tempera, Texturizing paste, Water miscible oil",
      },
      "Printing method": { printed: "Engraving, Lithography, Offset printing" },
      "Frame style": { none: "Unframed, Gallery wrapped, Canvas", wrapped: "Gallery wrapped, Canvas", floating: "Floater", matted: "Matted", ornate: "Ornate" },
      "Artwork frame material": { gold: "Gold, Gold-plated", metal: "Aluminum, Metal, Silver, Silver-plated", wood: "Wood" },
      "Artwork authenticity": { copy: "Reproduction" },
    });
    // Each value is one its attribute has: the same word is another number elsewhere.
    const of = (structure as unknown as { attributes: Record<string, [string, number[]]> }).attributes;
    for (const { id, ...values } of Object.values(attributes)) for (const n of Object.values(values).flat()) expect([id, n, of[id][1].includes(n as number)]).toEqual([id, n, true]);
    const has = (id: number, value: number, category: string = TAXONOMY.sheets[2]) => madeOf([told("Work", "", { category, attributes: { [id]: [value] } })])[0];
    expect(has(TAXONOMY.material.id, 605, TAXONOMY.paintings)).toEqual({ on: "canvas" });
    expect(has(TAXONOMY.style.id, 7887)).toMatchObject({ frame: "none" });
    expect(has(TAXONOMY.style.id, 7885)).toMatchObject({ frame: "floating" });
    expect(has(TAXONOMY.style.id, 7888)).toMatchObject({ mount: true });
    expect(has(TAXONOMY.frame.id, 20457)).toMatchObject({ frame: "wood" });
  });

  it("is read from its words, in any of the languages a store is in", () => {
    expect(one("Harbour", "Oil on canvas, 1889")).toEqual({ on: "canvas", year: 1889 });
    expect(one("Havn", "Olje på lerret, 60 x 80 cm")).toEqual({ on: "canvas" });
    expect(one("Hafen", "Öl auf Leinwand")).toEqual({ on: "canvas" });
    expect(one("Study", "Oil on board, 1911")).toEqual({ on: "board", year: 1911 });
    expect(one("Tide", "Lithograph")).toEqual({ on: "paper" });
    // An old sketch in oil on paper has long been laid down on something, and hangs as a painting does; a new one lies behind glass.
    expect(one("Beirut", "Oil on paper, probably 1850s")).toEqual({ on: "board", year: 1850 });
    expect(one("Dune", "Oil on paper")).toEqual({ on: "paper" });
  });

  it("takes no size, price or stock number for a year, and no poster for as old as its picture", () => {
    for (const words of ["Oil on canvas, 1500 x 1200 mm", "Oil on canvas, 1890 kr", "Oil on canvas, no. 21889", "Oil on canvas, 1998"]) expect(one("Work", words)?.year).toBeUndefined();
    expect(one("Harbour", "Poster of an oil on canvas from 1889")?.year).toBeUndefined();
  });

  it("is nothing where a product says nothing, and knows a set by its titles", () => {
    expect(one("Wool socks", "Warm and soft")).toBeUndefined();
    const [a, b, c] = madeOf([told("Tide I", "Lithograph"), told("Tide II", "Lithograph"), told("Dune", "Lithograph")]);
    expect(a?.set).toBeDefined();
    expect(b?.set).toBe(a?.set);
    expect(c?.set).toBeUndefined();
  });
});
