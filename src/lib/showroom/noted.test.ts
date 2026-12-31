import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { lookOf, NOTED, partSeen, READS, WRITES } from "./glsl/noted";

/** What stands between the brackets of a call, one by one. */
function given(call: string): string[] {
  const parts = [""];
  let deep = 0;
  for (const letter of call) {
    deep += letter === "(" ? 1 : letter === ")" ? -1 : 0;
    if (letter === "," && deep === 0) parts.push("");
    else parts[parts.length - 1] += letter;
  }
  return parts;
}
/** The shader's words as this language has them, for one of the numbers (`k`) a vector is made of. */
function words(text: string, k = 0): string {
  let one = text.replace(/\b(\w+)\.([xyzrgb]{2,3})\b/g, (_, name: string, letters: string) => `${name}.${letters[k]}`).replaceAll(">>", ">>>").replace(/\b(0x[0-9a-f]+|\d+)u\b/g, "$1");
  for (let at = one.search(/\bvec[23]\(/); at >= 0; at = one.search(/\bvec[23]\(/)) {
    const from = one.indexOf("(", at) + 1;
    let to = from;
    for (let deep = 1; deep > 0; to += 1) deep += one[to] === "(" ? 1 : one[to] === ")" ? -1 : 0;
    const parts = given(one.slice(from, to - 1));
    one = `${one.slice(0, at)}(${parts[k] ?? parts[0]})${one.slice(to)}`;
  }
  return one;
}
const KNOWN = `const { abs, sqrt } = Math, clamp = (v, least, most) => Math.min(Math.max(v, least), most), uint = (v) => Math.trunc(v), int = uint, float = Number;
  const inSteps = (v, most, r) => { ${/uint inSteps\(float v, float most, float r\) \{ (.+?) \}/.exec(NOTED)![1]} };`;
const run = (body: string, told: object) => new Function(...Object.keys(told), `${KNOWN}\n${body}`)(...Object.values(told)) as unknown;

describe("a picture at rest, drawn a quarter at a time (D1080)", () => {
  const camera = new THREE.PerspectiveCamera(52, 1.5, 0.05, 60);
  camera.position.set(1.2, 1.6, 3.4);
  camera.rotation.set(-0.1, 0.4, 0, "YXZ");
  camera.updateMatrixWorld();
  // A little beside the last, as each of them is.
  camera.projectionMatrix.elements[8] += 0.0011;
  camera.projectionMatrix.elements[9] -= 0.0007;
  const [wide, high] = [901, 602];
  const seen = (e: ArrayLike<number>, place: THREE.Vector3) => {
    const at = new THREE.Vector4(...place.toArray(), 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(new THREE.Matrix4().fromArray(Array.from(e)));
    return [at.x / at.w, at.y / at.w, at.z / at.w];
  };
  const places = [[0, 0.2, -2], [1.4, 2.9, -1.5], [-2, 1.1, 0], [0.8, 1.6, 1]].map(([x, y, z]) => new THREE.Vector3(x, y, z));

  it("shows every place where it lies in the whole picture, as near as it is there", () => {
    const whole = Array.from(camera.projectionMatrix.elements), all = [wide, high] as const, part = [Math.ceil(wide / 2), Math.ceil(high / 2)] as const;
    for (const from of [[0, 0], [part[0], 0], [0, part[1]], part] as const) for (const place of places) {
      const [now, then] = [seen(partSeen(whole, all, from, part), place), seen(whole, place)];
      for (const i of [0, 1] as const) expect(((now[i] + 1) / 2) * part[i] + from[i]).toBeCloseTo(((then[i] + 1) / 2) * all[i], 6);
      expect(now[2]).toBeCloseTo(then[2], 9);
    }
  });

  it("looks from each dot to what is seen in it", () => {
    const look = new THREE.Matrix3().fromArray(lookOf(camera.projectionMatrix.elements, camera.matrixWorld.elements, [wide, high]));
    for (const place of places) {
      const [x, y] = seen(camera.projectionMatrix.elements, place);
      const way = new THREE.Vector3(((x + 1) / 2) * wide, ((y + 1) / 2) * high, 1).applyMatrix3(look).normalize();
      expect(way.distanceTo(place.clone().sub(camera.position).normalize())).toBeLessThan(1e-9);
    }
  });

  // Both sides are the shader's own words. A bit too far to one side in either, and at rest everything mirrors as if it were made of something else.
  describe("writes down what is seen, and takes the same out again", () => {
    const said = /uint more = ([^;]+);\s+uvec2 kept_ = uvec2\(([^;]+)\);\s+outNoted = uvec4\(([^;]+)\);/.exec(WRITES)!;
    const [, more, faced, whole] = said, put = given(whole);
    interface Seen { silver: number; plate: { leaves: { r: number; g: number; b: number }; soft: number }; rough: number; f0: number; rays: boolean; gloss: { g: number }; dark: number }
    const MATT: Seen = { silver: -1, plate: { leaves: { r: 0, g: 0, b: 0 }, soft: 0 }, rough: 0, f0: 0, rays: false, gloss: { g: 0 }, dark: 0 };
    const MOST = Number(/gloss \*= gloss \* ([\d.]+);/.exec(READS)![1]);
    /** The two halves of what is told of the thing, as they lie beside the piece, the light and the flags. */
    const packs = (seen: Seen, lot: number, vPiece = 0, glass = false, swapped = false) =>
      run(`const more = (${words(more)}) >>> 0, packHalf2x16 = () => 0xabcd; return { y: (${words(put[1])}) >>> 0, w: (${words(put[3])}) >>> 0 };`, { ...seen, itself: { b: 1 }, min: Math.min, lot, vPiece, glass, swapped }) as { y: number; w: number };
    const takes = (noted: { y: number; w: number }, silver = -1) => {
      const line = (from: string) => words(new RegExp(`${from} = ([^;]+);`).exec(READS)![1]);
      const lines = /s\.rough = [^]*?dark = float[^;]+;/.exec(READS)![0], plate = /plate = Plate\(way_, (.+)\);/.exec(READS)![1], [leaves, , bent, soft] = given(plate);
      return run(`const more = (${line("uint more")}) >>> 0, piece = ${line("int piece")}, glass = ${words(/glass = ([^,]+),/.exec(READS)![1])}, moved = ${words(/moved = ([^,]+),/.exec(READS)![1])};
        const s = {}; let gloss = 1, dark; ${words(lines)}
        const spread = ${line("float spread")};
        return { piece, glass, moved, rough: s.rough, f0: s.f0, gloss, dark, leaves: [${[0, 1, 2].map((k) => words(leaves, k))}], bent: ${words(bent)}, soft: ${soft} };`, { noted, silver }) as { piece: number; glass: boolean; moved: boolean; rough: number; f0: number; gloss: number; dark: number; leaves: number[]; bent: number; soft: number };
    };
    const lots = Array.from({ length: 200 }, (_, i) => (i + 0.5) / 200), mean = (all: number[]) => all.reduce((a, b) => a + b, 0) / all.length;

    it("the two numbers of a way, without the packing a Mac fails at", () => {
      expect(`${NOTED}${WRITES}${READS}`).not.toMatch(/(un)?packSnorm2x16\(/);
      const back = /vec2 lies_ = (vec2\(noted[^;]+);/.exec(READS)![1];
      for (const x of [-1, -0.5, -1e-5, 0, 0.3, 0.99999, 1]) for (const y of [-1, -0.71, 0, 0.002, 1]) {
        const kept_ = [0, 1].map((k) => run(`return uint(${words(faced, k).replace("lies_", `lies_[${k}]`)});`, { lies_: [x, y] }) as number);
        const z = run(`return (${words(put[2])}) >>> 0;`, { kept_: { x: kept_[0], y: kept_[1] } }) as number;
        const [again, up] = [0, 1].map((k) => run(`return ${words(back, k)};`, { noted: { z } }) as number);
        // What faces along an axis does so to the last digit: a mirror's floor would lean.
        if (x === 0) expect(again).toBe(0);
        expect(Math.abs(again - x)).toBeLessThan(1 / 65_000);
        expect(Math.abs(up - y)).toBeLessThan(1 / 65_000);
      }
    });

    it("of a thing no mirror is: how rough, how much it mirrors, how much of that is seen, how dark", () => {
      for (const [rough, f0, g, dark] of [[0, 0, 0, 0], [1, 1, MOST, 1], [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, MOST, 0], [0, 0, 0, 1], [0.337, 0.04, 0.72, 0.4], [0.061, 0.055, 1.9, 0.83]]) {
        const all = lots.map((lot) => takes(packs({ ...MATT, rough, f0, rays: true, gloss: { g }, dark }, lot)));
        for (const one of all) {
          expect(Math.abs(one.rough - rough)).toBeLessThan(1.001 / 2047);
          expect(Math.abs(Math.sqrt(one.f0) - Math.sqrt(f0))).toBeLessThan(1.001 / 255);
          expect(Math.abs(Math.sqrt(one.gloss / MOST) - Math.sqrt(g / MOST))).toBeLessThan(1.001 / 1023);
          expect(Math.abs(one.dark - dark)).toBeLessThan(1.001 / 7);
        }
        // Over many pictures the steps go away.
        expect(mean(all.map((one) => one.rough))).toBeCloseTo(rough, 5);
        expect(mean(all.map((one) => one.dark))).toBeCloseTo(dark, 2);
      }
      expect(takes(packs({ ...MATT, gloss: { g: 1 } }, 0.5)).gloss).toBe(0); // no ray goes on from there
    });

    it("of a mirror: what it leaves of each colour, how rough it is, and whether it is bent", () => {
      for (const silver of [0, 1]) for (const [r, g, b, rough, bent] of [[1, 0, 0, 0, 0], [0, 1, 0, 0, 0], [0, 0, 1, 0, 0], [0, 0, 0, 0.1, 0], [0, 0, 0, 0, 1], [0.93, 0.71, 0.42, 0.034, 0]]) {
        const one = takes(packs({ ...MATT, silver, plate: { leaves: { r, g, b }, soft: bent ? 0.3 : 0 }, rough }, 0.5), silver);
        [r, g, b].forEach((leaves, k) => expect(Math.abs(one.leaves[k] - leaves)).toBeLessThan(0.501 / 255));
        expect(Math.abs(Math.sqrt(one.soft) - rough)).toBeLessThan(0.0501 / 63);
        expect(one.bent > 0).toBe(bent > 0);
      }
    });

    it("which piece it is, and what lies before it or beside it", () => {
      for (const seen of [MATT, { ...MATT, rough: 1, f0: 1, rays: true, gloss: { g: MOST }, dark: 1 }]) for (const piece of [0, 1, 4711, 16382]) for (const glass of [false, true]) for (const swapped of [false, true]) {
        expect(takes(packs(seen, 0.5, piece, glass, swapped))).toMatchObject({ piece, glass, moved: swapped });
      }
      // The light it sends has the other half of the word that the half of all this lies in.
      expect(packs({ ...MATT, rough: 1 }, 0.5).y & 0xffff).toBe(0xabcd);
    });

    it("and which way it faces", () => {
      const [, first, turned] = /vec2 lies_ = ([^;]+);\s+if \(n\.y < 0\.0\) lies_ = ([^;]+);/.exec(WRITES.replace("dot(abs(n), vec3(1.0))", "(abs(n.x) + abs(n.y) + abs(n.z))"))!, [, back, turns] = /vec3 way_ = ([^;]+);\s+if \(way_\.y < 0\.0\) way_\.xz = ([^;]+);/.exec(READS)!;
      for (const [x, y, z] of [[0, 1, 0], [0, -1, 0], [1, 0, 0], [0, 0, -1], [0.3, 0.2, -0.9], [-0.5, -0.7, 0.1], [0.8, -0.1, -0.4]]) {
        const n = new THREE.Vector3(x, y, z).normalize();
        const lies = run(`let lies_ = { x: ${words(first, 0)}, y: ${words(first, 1)} }; if (n.y < 0) lies_ = { x: ${words(turned, 0)}, y: ${words(turned, 1)} }; return lies_;`, { n }) as object;
        const way = run(`let way_ = { x: ${words(back, 0)}, y: ${words(back, 1)}, z: ${words(back, 2)} }; if (way_.y < 0) way_ = { ...way_, x: ${words(turns, 0)}, z: ${words(turns, 1)} }; return way_;`, { lies_: lies }) as THREE.Vector3;
        expect(new THREE.Vector3(way.x, way.y, way.z).normalize().distanceTo(n)).toBeLessThan(1e-9);
      }
    });
  });
});
