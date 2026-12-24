import { describe, expect, it } from "vitest";

import { BOARD } from "./by-hand";
import { STRAIGHT } from "./glsl/straight";
import { BESIDE, CHIPPED, CURVED, DULLED, STROKE, WORKS } from "./glsl/works";
import { LABEL_FACE } from "./label-type";
import { PLAQUE } from "./options";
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

describe("a painting that somebody walks past (D1080)", () => {
  it("has its varnish shine from the side they are on, and gets on from one to the other without a step as they pass its middle", () => {
    const told = new Function("aside", "clamp", "sign", `return ${/0\.3 \* \(0\.5 - (.+?) \* \(at\.x - 0\.5\)\)/.exec(PHOTO_FRAGMENT)![1]};`);
    const side = (aside: number) => told(aside, (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), Math.sign) as number;
    // A step of a millimetre, seen from two metres off.
    expect(Math.abs(side(0.0005) - side(0))).toBeLessThan(0.01);
    expect([side(-0.5), side(0), side(0.5)]).toEqual([-1, 0, 1].map((v) => expect.closeTo(v, 9)));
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

describe("a label's shadow on its wall (D1080)", () => {
  /** The shader's own words for it, made into the browser's. */
  const said = (name: string, ...takes: string[]) => new Function(...takes, new RegExp(`float ${name}\\([^)]*\\) \\{(.+)\\}\\n`).exec(STRAIGHT)![1]);
  const looseAt = (work: number) => said("looseAt", "work", "cos", "float")(work, Math.cos, Number) as number;
  const offWall = (right: number, work: number) => said("offWall", "right", "work", "looseAt", "exp")(right, work, looseAt, Math.exp) as number;
  /** What is left of the wall's light so far under the card's edge (-1), at its side (0) or over it (1), there along the card. */
  const left = (far: number, way: number, right: number, work: number) => {
    const line = /left \*= (1\.0 - \(0\.5 - .+?)offWall\(on\.x, work\)(.+);/.exec(BESIDE)!;
    return new Function("q", "off", "wall", "exp", `return ${line[1]}wall${line[2]};`)({ y: far * way }, far, offWall(right, work), Math.exp) as number;
  };
  const half = PLAQUE.wide / 2;

  it("grows along the card from the end that is taped to the loose one, on no two cards alike", () => {
    const seen = new Set<string>();
    let [right, clear] = [0, 0];
    for (let work = 0; work < 40; work += 1) {
      const to = Math.sign(looseAt(work)), ends = [-to, 0, to].map((x) => offWall(x * half, work));
      expect(ends[1]).toBeGreaterThan(ends[0]);
      expect(ends[2]).toBeGreaterThan(ends[1]);
      // Nowhere does it lie much deeper than its board is thick, or stand off like a shelf; nor does what is told of it run away beside it, where a lamp's light is asked after it as well.
      expect(ends[0]).toBeGreaterThan(0.8 * BOARD);
      expect(ends[2]).toBeLessThan(0.0038);
      expect(offWall(0.5 * to, work)).toBeLessThan(0.05);
      expect(offWall(-0.5 * to, work)).toBeGreaterThan(0);
      seen.add(ends[2].toFixed(5));
      right += to > 0 ? 1 : 0;
      clear += ends[2] > 1.3 * ends[0] ? 1 : 0;
    }
    expect(seen.size).toBeGreaterThan(30);
    expect(right).toBeGreaterThan(12);
    expect(right).toBeLessThan(28);
    // Now and then a card lies nearly even.
    expect(clear).toBeGreaterThan(28);
  });

  it("lies under it and hardly over it, dark at its very edge and gone a finger's breadth off", () => {
    for (let work = 0; work < 12; work += 1) for (const right of [-half, 0, half]) {
      const [under, side, over] = [-1, 0, 1].map((way) => left(0.0008, way, right, work));
      expect(under).toBeLessThan(0.75);
      expect(side).toBeGreaterThan(under);
      expect(over).toBeGreaterThan(0.9);
      expect(left(0.00001, -1, right, work)).toBeLessThan(0.15);
      expect(left(0.012, -1, right, work)).toBeGreaterThan(0.95);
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
  const [plain, ours] = [labelType("sans-serif"), labelType("sans-serif", true)];
  const card = (title: string, lines: string[], wide?: number, type = plain) => plaqueWords(pen(), { title, lines }, type, wide);
  const set = (...entry: Parameters<typeof card>) => card(...entry).rows;
  const words = (...entry: Parameters<typeof card>) => set(...entry).map(({ text }) => text);

  it("stand as a museum has them: who made the work, heavy, its title in italics and the year behind that, upright; then what it is, and last, smallest and palest what it costs", () => {
    for (const type of [plain, ours]) {
      const rows = set("Boats at Rest", ["Arthur Wesley Dow", "Oil on canvas, 1895", "66 \u00d7 91 cm", "kr 790"], 320, type);
      expect(rows.map(({ text }) => text)).toEqual(["Arthur Wesley Dow", "Boats at Rest,", "1895", "Oil on canvas", "66 \u00d7 91 cm", "kr 790"].map((text) => (text === "Boats at Rest," ? `${text} ` : text)));
      expect(rows.map(({ font }) => font.startsWith("italic"))).toEqual([false, true, false, false, false, false]);
      expect(rows.map(({ ink }) => ink)).toEqual([0, 1, 1, 1, 1, 2]);
      const [name, title, year, fact, , price] = rows;
      expect([size(title.font), size(year.font)]).toEqual([size(name.font), size(name.font)]);
      expect(size(fact.font)).toBeLessThan(size(name.font));
      expect(size(price.font)).toBeLessThan(size(fact.font));
      // The year goes on in the title's own line, right behind it.
      expect(year.at).toBe(title.at);
      expect(year.from).toBeCloseTo(title.from + 0.5 * size(title.font) * "Boats at Rest, ".length, 6);
      // The title stands close under the name, and air parts the two of them from the rest.
      expect(fact.at - title.at).toBeGreaterThan(title.at - name.at + 4);
    }
  });

  it("have a title without a maker first and larger: heavy, or in italics where the typeface has one weight only", () => {
    const wide = 210;
    for (const [type, look] of [[plain, "600"], [ours, "italic"]] as const) {
      const rows = set("Pitcher", ["47 \u00d7 70 cm", "kr 790"], wide, type), [title, , price] = rows;
      expect(rows.map(({ text }) => text)).toEqual(["Pitcher", "47 \u00d7 70 cm", "kr 790"]);
      expect(rows.map(({ font }) => font.split(" ")[0])).toEqual([look, "400", "400"]);
      expect(size(title.font)).toBeGreaterThan(size(set("Pitcher", ["Kari Nordmann", "2024"], wide, type)[0].font));
      // A price that has nothing but the title over it stands a whole line off that, and is no larger for it.
      const alone = set("Pitcher", ["kr 790"], wide, type);
      expect(alone[1].at - alone[0].at).toBeGreaterThan(2.2 * size(price.font));
      expect(alone[1].at - alone[0].at).toBeLessThan(3 * size(price.font));
      expect([size(alone[1].font), alone[1].ink]).toEqual([size(price.font), 2]);
    }
    // A store's own typeface comes without its italic, and a browser's makeshift one is not a typeface's.
    for (const { font } of set("Boats", ["Arthur Wesley Dow", "Oil on canvas, 1895"], 320, labelType('"Fraunces", serif'))) expect(font).not.toContain("italic");
  });

  it("have a card cut for them: as high as they need, with as much of it under them as over them, and never a strip", () => {
    for (const wide of [210, 320]) {
      const full = card("Suite de Paysages: Landscape, Plate 1, remarque, A Fish", ["Charles Marie Dulac", "Color lithograph", "\u20ac 240"], wide);
      const under = full.high - full.rows.at(-1)!.at;
      expect(under).toBeGreaterThan(18);
      expect(under).toBeLessThan(28);
      expect(card("Pitcher", ["kr 790,00"], wide).high).toBeLessThan(0.85 * full.high);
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
    expect(price.at - size_.at).toBeGreaterThan(24);
    for (const line of ["\u20ac 240", "240,00\u00a0\u20ac", "kr 790,00", "Fra kr 1\u00a0450,00", "1.450,00 kr.", "\u00a3240", "1 200 z\u0142", "Ft 12 000", "CHF 1200", "1200 RON"]) expect(costs(line)).toBe(true);
    for (const line of ["50 \u00d7 70 cm", "Oil on canvas, 1895", "1892\u201393", "Sold only as a set", "NASA, Operation IceBridge", "c. 1918\u201320", "Kr\u00f8ller", "Free gift"]) expect(costs(line)).toBe(false);
  });

  it("take only a year from what stands before it to the title, never a price or a size, and never two", () => {
    const lines = (...given: string[]) => words("Boats", given);
    expect(lines("Color aquatint, 1890\u201391")).toEqual(["Boats, ", "1890\u201391", "Color aquatint"]);
    expect(lines("Ink, colour, about 1831")).toEqual(["Boats, ", "about 1831", "Ink, colour"]);
    expect(lines("Oil on paper, probably 1850s")).toEqual(["Boats, ", "probably 1850s", "Oil on paper"]);
    expect(lines("42 \u00d7 59,4 cm", "Fra 12\u00a0490,00\u00a0kr")).toEqual(["Boats", "42 \u00d7 59,4 cm", "Fra 12 490,00 kr"]);
    expect(lines("Ink, wash and chalk")).toEqual(["Boats", "Ink, wash and chalk"]);
    expect(lines("Etching, 1890", "Frame, 1901")).toEqual(["Etching", "Boats, ", "1890", "Frame, 1901"]);
  });

  it("keep a year whole, and upright in a line of its own where the title leaves it no room", () => {
    const rows = set("Suite de Paysages: Landscape", ["Charles Marie Dulac", "Color lithograph, probably 1892\u201393"], 210);
    const year = rows.find(({ text }) => text.endsWith("93"))!;
    expect(year.text).toBe("probably 1892\u201393");
    expect(year.font).not.toContain("italic");
    expect(year.from).toBe(rows[0].from);
  });

  it("are broken as a typesetter does: after a comma, into even lines, and with no small word left hanging", () => {
    expect(words("The Bay of Marseille, Seen from L\u2019Estaque", [])).toEqual(["The Bay of Marseille,", "Seen from L\u2019Estaque"]);
    expect(words("Under the Great Wave off Kanagawa", [])).toEqual(["Under the Great Wave", "off Kanagawa"]);
    // No number is parted from what it counts, wherever a card ends.
    for (const wide of [210, 230, 246, 260, 283, 300, 320]) for (const { text } of set("Suite de Paysages: Landscape, Plate 7, remarque, Poppies", [], wide)) expect(text).not.toMatch(/Plate$/);
    // A last line may be short: "dune / sea" would be parted for the sake of evenness.
    expect(words("Issaouane dune sea, Algeria", [])).toEqual(["Issaouane dune sea,", "Algeria"]);
    expect(words("Skyline", ["Piet Mondrian", "Watercolor, ink and pencil on laid paper mounted on board, 1899"]).slice(3)).toEqual(["Watercolor, ink and pencil", "on laid paper mounted on board"]);
  });

  it("begin under each other, a mark that opens a line in the margin before it", () => {
    const [title, line] = set("\u00abStille vann\u00bb", ["50 \u00d7 70 cm"]);
    expect(title.from).toBeCloseTo(line.from - 0.5 * size(title.font), 6);
    expect(title.from).toBeGreaterThan(8);
    const [cloud, storm] = set("Cloud Study (Distant Storm)", [], 210);
    expect([cloud.text, storm.text, storm.from]).toEqual(["Cloud Study", "(Distant Storm)", cloud.from]);
  });

  it("are in the store's own typeface, and only without one in ours, or in a plain grotesque where that is not there", () => {
    for (const none of ["sans-serif", "Arial, sans-serif", "ui-sans-serif, system-ui, sans-serif", "system-ui"]) {
      expect(labelType(none).family).toBe('"Helvetica Neue", Helvetica, Arial, sans-serif');
      expect(labelType(none, true).family).toBe(`"${LABEL_FACE}", Georgia, serif`);
    }
    for (const here of [false, true]) for (const own of ['"Fraunces", serif', '"Arial Narrow", sans-serif']) expect(labelType(own, here)).toMatchObject({ family: own, heavy: 600, inked: 0 });
    // A store's typeface without a bold gets more ink instead: no browser makes one up.
    expect(labelType('"Fraunces", serif', true, true)).toMatchObject({ heavy: 400, inked: labelType("sans-serif", true).inked });
  });

  it("go on in the next line where one is too long for the card, and lose nothing", () => {
    const long = "Colour aquatint and drypoint on laid paper, 1890 to 1891";
    for (const wide of [210, 320]) {
      const rows = set("Woman Bathing", ["Mary Cassatt", long], wide);
      expect(rows.length).toBeGreaterThan(3);
      expect(rows.map(({ text }) => text.trim()).join(" ")).toBe("Mary Cassatt Woman Bathing, 1890 to 1891 Colour aquatint and drypoint on laid paper");
      for (const { text, font } of rows) expect(text.trim().length * 0.5 * size(font)).toBeLessThanOrEqual(wide - 42);
    }
  });

  it("are set smaller where a card would be too full, and stay on it", () => {
    const { rows, high } = card("The Wave off the Coast of Kanagawa, seen from the sea in the early morning of a day in winter", ["Katsushika Hokusai, also known as Iitsu", "Woodblock print, ink and colour on paper, about 1831", "Demo store 2", "\u20ac 240"]);
    expect(size(rows[0].font)).toBeLessThan(19);
    expect(size(rows.at(-1)!.font)).toBeGreaterThan(9.5);
    expect(high).toBeLessThanOrEqual(200);
    for (const { at } of rows) expect(at).toBeLessThan(high - 20);
    // However long a title is, nothing of it lands on the next card.
    const book = card("Handmade ".repeat(90), ["\u20ac 240"]);
    expect(book.high).toBe(200);
    for (const { at } of book.rows) expect(at).toBeLessThan(200);
  });

  it("stand on cards of one width through a room, no wider than most of them need", () => {
    const wide = (...titles: string[]) => plaqueWide(pen(), titles.map((title) => ({ title, lines: ["kr 790,00"] })), plain);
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

describe("a frame painted white (D1080)", () => {
  it("has lost a chip of its paint in one or two of a room's dozen, never in two side by side", () => {
    const told = new Function("batch", "fract", `return ${CHIPPED};`), fract = (v: number) => v - Math.floor(v);
    const batch = /batch = fract\((0\.618034) \* float\(uWork\) \+ (0\.35)\)/.exec(WORKS)!.slice(1).map(Number);
    const chipped = Array.from({ length: 24 }, (_, work) => told(fract(batch[0] * work + batch[1]), fract) as boolean);
    for (let i = 0; i + 12 <= chipped.length; i += 1) expect(chipped.slice(i, i + 12).filter(Boolean).length).toBeOneOf([1, 2]);
    expect(chipped.some((one, i) => one && chipped[i + 1])).toBe(false);
  });
});
