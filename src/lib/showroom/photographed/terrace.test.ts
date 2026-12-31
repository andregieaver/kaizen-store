import sharp from "sharp";
import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { BENCH, EDGE, LAWN, OUTDOORS_OF, TOP } from "./outdoors";
import { REACH } from "./ground";
import { HORIZON } from "./places";
import { tufts } from "./seam";
import { between_, createTerrace, scatter, SHEET } from "./terrace";

const PARK = OUTDOORS_OF.lawn;

describe("the terrace before the photographed garden", () => {
  it("has the same leaves in the same places every time", () => {
    expect(scatter(PARK).net.position).toEqual(scatter(PARK).net.position);
  });

  it("has as many as the day asks for, each on the slabs, on the bench or on the lawn, and none in the room", () => {
    for (const day of Object.values(OUTDOORS_OF)) {
      const { net, flat, many } = scatter(day), found = { [TOP]: 0, [BENCH.high[1]]: 0, [LAWN]: 0 };
      expect(many).toBe(day.leaves.many + day.fallen.many);
      expect(flat.position.length).toBe(many * 12);
      for (let at = 0; at < net.position.length; at += 3) {
        const [x, , z] = net.position.slice(at, at + 3), on = net.tint[at + 2];
        // None reaches farther than its own half length towards the glass.
        found[on]++;
        expect(Math.max(x - 3.25, z - 4.39)).toBeGreaterThan(-0.12);
        // What lies on the slabs may hang over their edge, what lies on the lawn over its beginning.
        const past = Math.max(x - EDGE.x, z - EDGE.z);
        expect(on === LAWN ? past > -0.13 && past < 5.2 : past < 0.2).toBe(true);
      }
      expect(Object.values(found).every((v) => v > 0)).toBe(true);
    }
  });

  it("lets every leaf on stone touch it, and none stand up higher than 5.5 cm", () => {
    for (const day of Object.values(OUTDOORS_OF)) {
      const { net } = scatter(day), leaves = new Map<string, { on: number; cell: number; heights: number[] }>();
      for (let at = 0; at < net.position.length / 3; at++) {
        // Each leaf is as bright and as pale as no other. Its corners lie in five rows of seven, the fourth of the third row in the middle of its cell.
        const [bright, pale, on] = net.tint.slice(at * 3, at * 3 + 3), name = `${bright} ${pale}`, leaf = leaves.get(name) ?? { on, cell: 0, heights: [] };
        if (leaf.heights.length === 17) leaf.cell = Math.floor(net.uv[at * 2 + 1] / SHEET.high) * SHEET.across + Math.floor(net.uv[at * 2] / SHEET.wide);
        leaf.heights.push(net.position[at * 3 + 1] - on);
        leaves.set(name, leaf);
      }
      const stone = [...leaves.values()].filter(({ on }) => on !== LAWN);
      expect(stone.length).toBe(day.leaves.many);
      for (const { cell, heights } of stone) {
        expect(heights.length).toBe(35);
        // As it is drawn, along the rim of the leaf's own picture: outside of it the cell is empty.
        const drawn = Array.from({ length: 32 }, (_, n) => between_(heights, 7, (0.5 + SHEET.long * Math.cos((n * Math.PI) / 16)) * 6, (0.5 + SHEET.sides[cell] * Math.sin((n * Math.PI) / 16)) * 4)).concat(heights[17]);
        expect(Math.min(...drawn)).toBeGreaterThan(0);
        expect(Math.min(...drawn)).toBeLessThan(0.003);
        expect(Math.max(...drawn)).toBeLessThan(0.055);
      }
    }
  });

  it("has grass over its edge that is rooted behind it, hangs down no lower than the slabs and stays few enough", () => {
    for (const day of Object.values(OUTDOORS_OF)) {
      const net = tufts(day), [place, own] = ["position", "own"].map((name) => net.getAttribute(name)), many = place.count / 4;
      expect(net.getIndex()?.count).toBe(many * 6);
      expect(many * 2).toBeLessThan(6000);
      let over = 0;
      for (let at = 0; at < place.count; at++) {
        const [x, y, z] = [place.getX(at), place.getY(at), place.getZ(at)], past = Math.max(x - EDGE.x, z - EDGE.z);
        // A foot, half a tuft's width to either side of its root; a tip.
        if (own.getY(at) === 0) expect(past).toBeGreaterThan(-0.12);
        else if (past < 0) over++;
        if (past < -0.01) expect(y).toBeGreaterThan(own.getY(at) === 0 ? LAWN - 0.001 : TOP);
      }
      expect(over).toBeGreaterThan(200);
    }
  });
});

describe("the lawn as a mirror ceiling shows it", () => {
  const read: string[] = [];
  const terrace = (key: "lawn" | "court") => {
    read.length = 0;
    return createTerrace(OUTDOORS_OF[key], "https://x/photographed/court/", {}, (thing) => thing, async (file) => (read.push(file.split("/").at(-1)!), new THREE.Texture()));
  };
  const far = (mesh: THREE.Mesh) => Math.max(...(mesh.geometry.getAttribute("position").array as Float32Array));

  it("is a piece of its own, seen from above alone", async () => {
    const { things, above } = await terrace("lawn"), near = things[0], wide = await above();
    const told = (mesh: THREE.Mesh) => (mesh.material as THREE.RawShaderMaterial).uniforms.uAbove.value;
    expect([told(near), told(wide)]).toEqual([false, true]);
    // Both go on to where the photograph is as fine as the screen: under the trees.
    for (const mesh of [near, wide]) expect(far(mesh)).toBeGreaterThan(EDGE.x + 20);
    expect(near.renderOrder).toBe(wide.renderOrder);
  });

  it("costs the court nothing before a mirror ceiling asks for it", async () => {
    const { above } = await terrace("court");
    expect(read).not.toContain("lawn.webp");
    await above();
    expect(read).toContain("lawn.webp");
  });
});

describe("the lawn at the foot of the terrace", () => {
  const terrace = async (key: "lawn" | "court") => {
    const read: [string, number | undefined][] = [];
    const made = await createTerrace(OUTDOORS_OF[key], `https://x/photographed/${key}/`, {}, (thing) => thing, async (file, _again, _light, side) => (read.push([new URL(file, "https://x/").pathname, side]), new THREE.Texture()));
    return { ...made, read };
  };

  it("comes to the court only once the room has opened, and as small as it is asked for", async () => {
    const { near, things, read } = await terrace("court"), own = "/photographed/court/ground.webp";
    expect(read.map(([file]) => file)).not.toContain(own);
    const mesh = await near!(1024);
    expect(read.at(-1)).toEqual([own, 1024]);
    // Over the photograph, and under all that lies on the lawn.
    expect(things.every((thing) => thing.renderOrder > mesh.renderOrder)).toBe(true);
    const place = mesh.geometry.getAttribute("position");
    for (let i = 0; i < place.count; i++) expect([place.getY(i), Math.max(place.getX(i) - EDGE.x, place.getZ(i) - EDGE.z)]).toEqual([expect.closeTo(LAWN, 5), expect.closeTo(place.getX(i) > EDGE.x || place.getZ(i) > EDGE.z ? REACH : -0.03, 5)]);
  });

  it("is there from the first in the autumn lawn, whose photograph was taken on it", async () => {
    const { near, read } = await terrace("lawn");
    expect(near).toBeNull();
    expect(read.map(([file]) => file)).toContain("/photographed/terrace/lawn.webp");
  });
});

describe("the finer pictures that come once the room is open", () => {
  const dots = async (file: string) => sharp(`public/showroom/photographed/${file}`).metadata().then(({ width, height }) => width * height);
  const held = (many: number) => (many * 4 * 4) / 3 / 2 ** 20;

  it("take less than forty megabytes more of a phone, and of one with little memory less than thirty-two", async () => {
    for (const key of ["court", "lawn"] as const) {
      const finer = held(await dots(`${key}/colour.webp`)) - held(await dots(`${key}/small/colour.webp`)), near = key === "court";
      expect(finer + (near ? held(await dots("court/ground.webp")) : 0)).toBeLessThan(40);
      expect(finer + (near ? held(1024 ** 2) : 0)).toBeLessThan(32);
    }
  });

  it("and the strip along the horizon, which only a phone with memory to spare has, twelve more at most", async () => {
    for (const key of ["court", "lawn"]) {
      const { width, height } = await sharp(`public/showroom/photographed/${key}/horizon.webp`).metadata();
      expect([width, height]).toEqual([6144, HORIZON[1] - HORIZON[0]]);
      expect(held(width * height)).toBeLessThanOrEqual(12);
    }
  });

  it("are as large as the shaders take them to be", async () => {
    for (const key of ["court", "lawn"]) expect([await dots(`${key}/small/colour.webp`), await dots(`${key}/colour.webp`), await dots(`${key}/large.webp`)]).toEqual([2048 * 768, 4096 * 1536, 6144 * 2304]);
  });
});
