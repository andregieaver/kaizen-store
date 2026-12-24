import { describe, expect, it } from "vitest";

import { CHIPPED, CURVED, DULLED, MOULDING, STROKE, WORKS } from "./glsl/works";
import { PHOTO_FRAGMENT } from "./photo-shaders";
import { costs, labelType, plaqueWide, plaqueWords, signType, spread } from "./textures";

/** A few lines of the shader's language made into the browser's own, one number where the shader has two. */
function run(words: string, names: string[], gives: string): (...values: number[]) => number[] {
  const plain = words.replace(/\bvec2 /g, "let ");
  const made = new Function("dot", ...names, `${plain}\nreturn [${gives}];`);
  return (...values) => made((a: number, b: number) => a * b, ...values) as number[];
}

describe("a work seen closer than its file is fine (D1080)", () => {
  const curved = run(CURVED, ["t"], "w0, w1, w2, w3");
  const steps = Array.from({ length: 21 }, (_, i) => i / 20);

  it("shows the file's own dots where they are, and never lighter or darker for being drawn larger", () => {
    curved(0).forEach((share, i) => expect(share).toBeCloseTo(i === 1 ? 1 : 0, 9));
    curved(1).forEach((share, i) => expect(share).toBeCloseTo(i === 2 ? 1 : 0, 9));
    for (const t of steps) expect(curved(t).reduce((all, share) => all + share, 0)).toBeCloseTo(1, 9);
  });

  it("keeps an even passage from one colour to another even", () => {
    for (const t of steps) expect(curved(t).reduce((all, share, i) => all + share * (i - 1), 0)).toBeCloseTo(t, 9);
  });
});

describe("the relief a painting is given from its own picture (D1080)", () => {
  const lean = (c: number) => run(STROKE, ["c"], "lean")(c)[0];

  it("comes from strokes: a hard edge between black and white, as in a print or a photograph, gives less than a brush does", () => {
    const edge = Math.log(1.05 / 0.05);
    expect(Math.abs(lean(edge))).toBeLessThan(Math.abs(lean(0.06)));
  });

  it("is low however strong the picture, and none where it is one colour", () => {
    for (let c = -4; c <= 4; c += 0.05) expect(Math.abs(lean(c))).toBeLessThan(0.19);
    expect(lean(0)).toBeCloseTo(0, 9);
  });

  it("leans away from the lighter side, which lies higher", () => {
    expect(lean(0.2)).toBeLessThan(0);
    expect(lean(-0.2)).toBeCloseTo(-lean(0.2), 9);
  });
});

describe("the upper edge of a work, where its cloth goes round the stretcher under a lamp (D1080)", () => {
  type Round = { nearBy: (wide: number) => number; turnsAt: (far: number, round: number, wide: number) => number; roundOf: (along: number, hand: number) => number; dulled: (rough: number, turned: number, hand: number) => number };
  const smooth = (a: number, b: number, v: number) => {
    const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
    return t * t * (3 - 2 * t);
  };
  const mixed = (a: number, b: number, t: number) => a + (b - a) * t;
  /** What the plaster's bumps tell the shader: patches from 0 to 1, one for each whole place. */
  const uneven = (p: number) => {
    const at = (i: number) => Math.abs(Math.sin(i * 91.7) * 43758.5453) % 1;
    return mixed(at(Math.floor(p)), at(Math.floor(p) + 1), smooth(0, 1, p - Math.floor(p)));
  };
  /** The shader's own words for it, made into the browser's. */
  const { nearBy, turnsAt, roundOf, dulled } = ((): Round => {
    const own = ["nearBy", "turnsAt", "roundOf"].map((name) => {
      const [, takes, does] = new RegExp(`float ${name}\\(([^)]*)\\) \\{([\\s\\S]*?)\\}\\n`).exec(WORKS)!;
      return `const ${name} = (${takes.replace(/float /g, "")}) => {${does.replace(/float /g, "let ")}};`;
    });
    const made = `${own.join("\n")}\nreturn { nearBy, turnsAt, roundOf, dulled: (rough, turned, hand) => { const s = { rough }; ${DULLED} return s.rough; } };`;
    return new Function("smoothstep", "mix", "min", "max", "vec2", "uneven", "uWork", made)(smooth, mixed, Math.min, Math.max, (x: number) => x, uneven, 3) as Round;
  })();
  /** How light a row of dots is along that edge, black paint under varnish: each dot is what 48 looks at it come to, and a lamp gleams where the cloth faces half way between it and the eye. */
  const row = (wide: number, hand: number, beside: number) => Array.from({ length: 160 }, (_, dot) => {
    let sum = 0;
    for (let look = 0; look < 48; look += 1) {
      const along = (dot + ((look * 0.7548776662) % 1)) * wide, far = (beside + ((look * 0.569840291) % 1)) * wide;
      const turned = turnsAt(far, roundOf(along, hand), wide), film = smooth(0.62, 0.3, dulled(0.3, turned, hand)) * (1 - 0.8 * smooth(0.1, 0.35, turned));
      const facing = Math.cos(Math.atan(turned) - 0.54) ** 2 * (0.0375 - 1) + 1;
      sum += 0.02 * (1 + 0.8 * Math.sin(Math.atan(turned))) + (film * 0.0375) / (facing * facing);
    }
    return sum / 48;
  });
  const ragged = (dots: number[]) => (Math.max(...dots) - Math.min(...dots)) / (dots.reduce((all, v) => all + v, 0) / dots.length);

  it("is one even line from two metres on, hardly lighter than what lies beside it: never a row of single bright dots", () => {
    for (const wide of [0.0026, 0.0035, 0.005]) {
      const rows = (hand: number) => [0, 0.4, 0.8].map((beside) => row(wide, hand, beside)), flat = row(wide, nearBy(wide), 9)[0];
      for (const dots of rows(nearBy(wide))) {
        expect(ragged(dots)).toBeLessThan(0.05);
        expect(Math.max(...dots)).toBeLessThan(1.4 * flat);
      }
      // With all its own small marks the same edge gleams here and there, and six times as light.
      expect(Math.max(...rows(1).map(ragged))).toBeGreaterThan(0.7);
      expect(Math.max(...rows(1).flat())).toBeGreaterThan(4 * flat);
    }
  });

  it("is pulled here more and there less for whoever stands close by", () => {
    const seen = Array.from({ length: 40 }, (_, i) => roundOf(i * 0.021, nearBy(0.0006)));
    expect(Math.max(...seen) / Math.min(...seen)).toBeGreaterThan(1.6);
    expect(new Set(Array.from({ length: 40 }, (_, i) => roundOf(i * 0.021, nearBy(0.003)))).size).toBe(1);
  });
});

describe("a canvas in its frame (D1080)", () => {
  it("lies a little askew in it, with a gap that is never more than three millimetres narrower and has no step in it, whichever work it is", () => {
    const words = /free = uBar > 0\.0 \? lip - (.+?) : in_;/.exec(PHOTO_FRAGMENT)![1].replaceAll("vAt.yx", "at").replaceAll("float(uWork)", "work");
    // What is left of each side's gap, across and upright each by itself.
    const taken = [1, 2].map((k) => new Function("work", "side", "at", "fract", `return ${words.replace(/sign\(q\) \* vec2\(([\d.]+), ([\d.]+)\)/, `side * $${k}`)};`));
    const fract = (v: number) => v - Math.floor(v);
    for (let work = 0; work < 40; work += 1)
      for (const one of taken) for (const side of [-1, 1]) {
        const along = Array.from({ length: 101 }, (_, i) => one(work, side, i / 100, fract) as number), steps = along.slice(1).map((v, i) => Math.abs(v - along[i]));
        expect(Math.max(...steps), `work ${work}`).toBeLessThan(1e-5);
        expect(Math.min(...along)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...along)).toBeLessThanOrEqual(0.003);
      }
  });
});

describe("the words on a plaque (D1080)", () => {
  /** A pen that takes every letter for half as wide as its type is high. */
  const pen = () => {
    const g = { font: "", measureText: (text: string) => ({ width: text.length * 0.5 * size(g.font) }) as TextMetrics };
    return g;
  };
  const size = (font: string) => Number(/([\d.]+)px/.exec(font)![1]);
  const card = (title: string, lines: string[], wide?: number) => plaqueWords(pen(), { title, lines }, "sans-serif", wide);
  const set = (...entry: Parameters<typeof card>) => card(...entry).rows;
  const words = (...entry: Parameters<typeof card>) => set(...entry).map(({ text }) => text);

  it("are its title, heavy, and under it who made the work, what it is, and the year by itself, all lighter and smaller", () => {
    const rows = set("Boats at Rest", ["Arthur Wesley Dow", "Oil on canvas, 1895"]);
    expect(rows.map(({ text }) => text)).toEqual(["Boats at Rest", "Arthur Wesley Dow", "Oil on canvas", "1895"]);
    expect(rows.map(({ font }) => font.split(" ")[0])).toEqual(["600", "400", "400", "400"]);
    expect(rows.map(({ font }) => size(font))).toEqual([21, 16, 16, 16]);
    // The name stands close under the title, and air parts the two of them from the rest.
    const [name, facts, year] = rows.slice(1).map(({ at }, i) => at - rows[i].at);
    expect(facts).toBeGreaterThan(name + 4);
    expect(year).toBeLessThan(name);
  });

  it("have a card cut for them: as high as they need, with as much of it under them as over them, and never a strip", () => {
    for (const wide of [210, 320]) {
      const full = card("Suite de Paysages: Landscape, Plate 1, remarque, A Fish", ["Charles Marie Dulac", "Color lithograph", "\u20ac 240"], wide);
      const under = full.high - full.rows.at(-1)!.at;
      expect(under).toBeGreaterThan(18);
      expect(under).toBeLessThan(28);
      expect(card("Pitcher", ["kr 790,00"], wide).high).toBeLessThan(0.75 * full.high);
      expect(card("Pitcher", [], wide).high).toBeCloseTo(0.4 * wide, 6);
    }
  });

  it("have what a thing costs last, whatever stands between, a little apart, and at the foot of a card with room to spare", () => {
    const foot = (...entry: Parameters<typeof card>) => ((one) => ({ ...one.rows.at(-1)!, under: one.high - one.rows.at(-1)!.at }))(card(...entry));
    for (const wide of [210, 246, 283, 320]) {
      for (const lines of [["kr 790,00"], ["50 \u00d7 70 cm", "Fra 12\u00a0490,00\u00a0kr"]]) expect(foot("Pitcher", lines, wide).under).toBeCloseTo(22.6, 6);
    }
    expect(foot("Pitcher", ["kr 790,00"]).text).toBe("kr 790,00");
    const [size_, price] = set("A large dish painted by hand with a blue glaze and a rim of gold", ["\u00d8 32 \u00d7 4 cm", "\u20ac 240"]).slice(-2);
    expect(price.at - size_.at).toBeGreaterThan(25);
    for (const line of ["\u20ac 240", "240,00\u00a0\u20ac", "kr 790,00", "Fra kr 1\u00a0450,00", "1.450,00 kr.", "\u00a3240", "1 200 z\u0142", "Ft 12 000", "CHF 1200", "1200 RON"]) expect(costs(line)).toBe(true);
    for (const line of ["50 \u00d7 70 cm", "Oil on canvas, 1895", "1892\u201393", "Sold only as a set", "NASA, Operation IceBridge", "c. 1918\u201320", "Kr\u00f8ller", "Free gift"]) expect(costs(line)).toBe(false);
  });

  it("part only a year from what stands before it, never a price or a size", () => {
    const lines = (...given: string[]) => words("Boats", given).slice(1);
    expect(lines("Color aquatint, 1890\u201391")).toEqual(["Color aquatint", "1890\u201391"]);
    expect(lines("Ink, colour, about 1831")).toEqual(["Ink, colour", "about 1831"]);
    expect(lines("Oil on paper, probably 1850s")).toEqual(["Oil on paper", "probably 1850s"]);
    expect(lines("42 \u00d7 59,4 cm", "Fra 12\u00a0490,00\u00a0kr")).toEqual(["42 \u00d7 59,4 cm", "Fra 12 490,00 kr"]);
    expect(lines("Ink, wash and chalk")).toEqual(["Ink, wash and chalk"]);
  });

  it("are broken as a typesetter does: after a comma, into even lines, and with no small word left hanging", () => {
    expect(words("The Bay of Marseille, Seen from L\u2019Estaque", [])).toEqual(["The Bay of Marseille,", "Seen from L\u2019Estaque"]);
    expect(words("Under the Great Wave off Kanagawa", [])).toEqual(["Under the Great Wave", "off Kanagawa"]);
    // A last line may be short: "dune / sea" would be parted for the sake of evenness.
    expect(words("Issaouane dune sea, Algeria", [])).toEqual(["Issaouane dune sea,", "Algeria"]);
    expect(words("Skyline", ["Piet Mondrian", "Watercolor, ink and pencil on laid paper mounted on board, 1899"]).slice(2)).toEqual(["Watercolor, ink and pencil", "on laid paper mounted on board", "1899"]);
  });

  it("begin under each other, a mark that opens a line in the margin before it", () => {
    const [title, line] = set("\u00abStille vann\u00bb", ["50 \u00d7 70 cm"]);
    expect(title.from).toBeCloseTo(line.from - 0.5 * size(title.font), 6);
    expect(title.from).toBeGreaterThan(8);
    const [cloud, storm] = set("Cloud Study (Distant Storm)", [], 210);
    expect([cloud.text, storm.text, storm.from]).toEqual(["Cloud Study", "(Distant Storm)", cloud.from]);
  });

  it("are in one plain grotesque where the store has no typeface of its own", () => {
    for (const none of ["sans-serif", "Arial, sans-serif", "ui-sans-serif, system-ui, sans-serif", "system-ui"]) expect(labelType(none)).toBe('"Helvetica Neue", Helvetica, Arial, sans-serif');
    expect(labelType('"Fraunces", serif')).toBe('"Fraunces", serif');
    expect(labelType('"Arial Narrow", sans-serif')).toBe('"Arial Narrow", sans-serif');
  });

  it("go on in the next line where one is too long for the card, and lose nothing", () => {
    const long = "Colour aquatint and drypoint on laid paper, 1890 to 1891";
    for (const wide of [210, 320]) {
      const rows = set("Woman Bathing", ["Mary Cassatt", long], wide);
      expect(rows.length).toBeGreaterThan(3);
      // Only the comma before the year is gone: the year has a line of its own.
      expect(rows.slice(2).map(({ text }) => text).join(" ")).toBe(long.replace(",", ""));
      for (const { text, font } of rows) expect(text.length * 0.5 * size(font)).toBeLessThanOrEqual(wide - 42);
    }
  });

  it("are set smaller where a card would be too full, and stay on it", () => {
    const { rows, high } = card("The Wave off the Coast of Kanagawa, seen from the sea in the early morning of a day in winter", ["Katsushika Hokusai, also known as Iitsu", "Woodblock print, ink and colour on paper, about 1831", "Demo store 2", "\u20ac 240"]);
    expect(size(rows[0].font)).toBeLessThan(21);
    expect(size(rows.at(-1)!.font)).toBeGreaterThan(9.5);
    expect(high).toBeLessThanOrEqual(200);
    for (const { at } of rows) expect(at).toBeLessThan(high - 20);
    // However long a title is, nothing of it lands on the next card.
    const book = card("Handmade ".repeat(90), ["\u20ac 240"]);
    expect(book.high).toBe(200);
    for (const { at } of book.rows) expect(at).toBeLessThan(200);
  });

  it("stand on cards of one width through a room, no wider than most of them need", () => {
    const wide = (...titles: string[]) => plaqueWide(pen(), titles.map((title) => ({ title, lines: ["kr 790,00"] })), "sans-serif");
    const few = wide("Pitcher", "Moon jar");
    expect(few).toBeLessThan(0.7 * 320);
    // One title of eight broken in two is no reason to cut the others a wider card; where every one is long, they get it.
    expect(wide("Candle holders, set of three", ...Array<string>(7).fill("Cups"))).toBe(few);
    expect(wide("Candle holders, pair", "Shallow serving dish")).toBeGreaterThan(few);
  });
});

describe("the store's name on the wall, cut from film (D1080)", () => {
  it("is set in the store's own typeface, and only without one in a sign-maker's", () => {
    expect(signType('"Fraunces", serif')).toBe('"Fraunces", serif');
    expect(signType("Arial Narrow, sans-serif")).toBe("Arial Narrow, sans-serif");
    for (const font of ["serif", "sans-serif", "ui-sans-serif, system-ui, sans-serif", '"Times New Roman", Times, serif', "Arial"]) expect(signType(font)).toMatch(/^"Helvetica Neue"/);
  });

  it("has the small line's letters apart, but not those of a script that joins them", () => {
    expect(spread("To 1920", true).replaceAll("\u200a", "")).toBe("TO 1920");
    expect(spread("To 1920", true).length).toBeGreaterThan(spread("To 1920", false).length);
    expect(spread("معرض الشتاء", true)).toBe("معرض الشتاء");
  });
});

const fract = (v: number) => v - Math.floor(v);
/** The number a frame is made of, by which work hangs in it. */
const batchOf = ((): ((work: number) => number) => {
  const [step, first] = /batch = fract\((0\.618034) \* float\(uWork\) \+ (0\.35)\)/.exec(WORKS)!.slice(1).map(Number);
  return (work) => fract(step * work + first);
})();

const clamped = (a: number, b: number, v: number) => Math.min(Math.max((v - a) / (b - a), 0), 1), smooth = (a: number, b: number, v: number) => clamped(a, b, v) ** 2 * (3 - 2 * clamped(a, b, v));

describe("what shines on a work (D1080)", () => {
  it("is by day a pale veil on one side of a pane, strongest in its upper corner, and never over the middle of the picture", () => {
    const [, bowed] = /vec2 q = ([\d.]+) \* \(picture/.exec(PHOTO_FRAGMENT)!.map(Number);
    const [, least, more, from, to, per, aside, up] = /mix\(([\d.]+) \+ ([\d.]+) \* smoothstep\(([\d.]+), ([\d.]+), length\(([\d.]+) \* q \/ uHalf \+ vec2\(([\d.]+) \* lean, ([\d.]+)\)\)\)/.exec(PHOTO_FRAGMENT)!.map(Number);
    // across, high: how far from the middle, as a share of half the opening. lean: each pane's own.
    const gives = (across: number, high: number, lean: number) => least + more * smooth(from, to, Math.hypot(per * bowed * across + aside * lean, per * bowed * high + up));
    for (const lean of [-0.5, -0.2, 0, 0.3, 0.5]) {
      expect(gives(0, 0, lean)).toBeLessThan(0.052);
      expect(gives(Math.sign(lean) * 0.9, 0.9, lean)).toBeGreaterThan(0.1);
      expect(gives(0, 0.9, lean)).toBeGreaterThan(1.4 * gives(0, -0.9, lean));
      // Nowhere more than plain glass with two faces, and as much again for the windows, which no picture tells as bright as they are.
      expect(gives(1, 1, lean)).toBeLessThanOrEqual(0.16);
    }
    for (const lean of [-0.5, 0.5]) expect(gives(2 * lean, 0, lean)).toBeGreaterThan(2 * gives(-2 * lean, 0, lean));
  });

  it("is a lamp along a bar's edge, where that leans halfway to the eye, for who stands still; and paint has no glints", () => {
    const [, when] = /bool ridged = ([^;]+);/.exec(PHOTO_FRAGMENT)!, [, much, least] = /float film = (ridged [^;]+?), broad = ridged \? max\(s\.rough, ([\d.]+)\) : [\d.]+;/.exec(PHOTO_FRAGMENT)!;
    const film = new Function("framed", "uRest", "glass", `const uHeld = 1, gloss = { g: 1 }, dusty = 0, s = { f0: 0.04 }, ridged = ${when}; return ${much};`) as (framed: boolean, rest: number, glass: boolean) => number;
    expect(film(true, 1, false)).toBe(1);
    expect(film(true, 0, false)).toBe(0);
    for (const rest of [0, 1]) expect(film(false, rest, false)).toBe(0);
    // How much of a lamp that shines from up in front, some fifty degrees off, comes to one who stands aside, in shares of white: off is how far a place leans away from halfway.
    const gleam = (off: number) => { const a2 = Number(least) ** 4, c = Math.cos(off) ** 2 * (a2 - 1) + 1; return (0.04 * a2) / (4 * c * c); };
    expect(gleam(0)).toBeGreaterThan(0.5);
    expect(gleam(0.55)).toBeLessThan(0.0025);
  });
});

describe("the frames of a room (D1080)", () => {
  it("are cut from three mouldings, and no two side by side from the same", () => {
    const told = new Function("batch", "fract", `return Math.floor(${MOULDING});`), kinds = Array.from({ length: 60 }, (_, work) => told(batchOf(work), fract) as number);
    for (let i = 0; i + 8 <= kinds.length; i += 1) expect(new Set(kinds.slice(i, i + 8)).size).toBe(3);
    expect(kinds.some((kind, i) => kind === kinds[i + 1])).toBe(false);
  });

  it("shade what hangs in them right under their upper bar, twice as far down where they are twice as deep, and never to black", () => {
    const [, near, reach, wide, low, high] = /far = ([\d.]+) \* exp\(-([\d.]+) \* off\) \+ ([\d.]+) \* smoothstep\(vec2\([\d.]+, ([\d.]+)\), vec2\([\d.]+, ([\d.]+)\), off\)/.exec(WORKS)!.map(Number);
    const shade = (down: number, lip: number, much = 0.5) => 1 - much * (near * Math.exp((-reach * down) / lip) + wide * smooth(low, high, down / lip));
    expect(shade(0, 0.01)).toBeGreaterThan(0.35);
    expect(shade(0, 0.01)).toBeLessThan(0.6);
    for (let down = 0; down < 0.05; down += 0.001) {
      expect(shade(down + 0.001, 0.01)).toBeGreaterThanOrEqual(shade(down, 0.01));
      expect(shade(2 * down, 0.02)).toBeCloseTo(shade(down, 0.01), 9);
    }
    // From the roof's window, over a lip a centimetre high, all the light is there again three centimetres down.
    expect(shade(0.03, 0.01)).toBeGreaterThan(0.98);
  });
});

describe("a painted canvas (D1080)", () => {
  it("has its paint dragged over the edge, here a quarter of the way to the wall and there all of it: no side is bare, and no two hands' breadths of it are alike", () => {
    const [least, more] = /past_ = white \? .+? : whole \* \(([\d.]+) \+ ([\d.]+) \* past_\)/.exec(WORKS)!.slice(1).map(Number);
    expect(least).toBeGreaterThanOrEqual(0.2);
    expect(least + more).toBeGreaterThan(1);
  });
});

describe("a frame painted white (D1080)", () => {
  it("has lost a chip of its paint in every room once or twice, also in one of three works, and never in two side by side", () => {
    const told = new Function("uWork", "room", "int", `return ${CHIPPED};`), places = new Set<number>();
    for (const room of [0, 0.2, 0.34, 0.5, 0.67, 0.99]) {
      const chipped = Array.from({ length: 24 }, (_, work) => told(work, room, Math.floor) as boolean);
      expect(chipped.slice(0, 3).filter(Boolean).length).toBe(1);
      expect(chipped.slice(0, 12).filter(Boolean).length).toBeOneOf([1, 2]);
      expect(chipped.some((one, i) => one && chipped[i + 1])).toBe(false);
      places.add(chipped.indexOf(true));
    }
    expect(places.size).toBe(3);
  });

  it("shows it where a frame is painted, on its face and never on its lip, and only by a lower corner", () => {
    const from = WORKS.indexOf(`if (${CHIPPED}`), rule = WORKS.slice(from, WORKS.indexOf("{", from)), drawn = WORKS.slice(from, WORKS.indexOf("}", from));
    expect(from).toBeGreaterThan(0);
    // The nearest branch before it is the one for frames that are not of wood.
    expect(WORKS.slice(WORKS.lastIndexOf("if (wood) {", from), from)).toContain("} else {");
    expect(rule).toContain("!lip && vAt.y < 0.0");
    expect(drawn).toMatch(/s\.tone = mix\(.*off/);
  });
});
