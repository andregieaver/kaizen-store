import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";

import { fallenSheet, STRIPS } from "./fallen";
import { quarterPictures } from "./quarters";
import { usesOf } from "./uses";

/** What the photoreal look draws ahead of its pictures and in parts of them (D1080), on a graphics card that only writes down what it is asked for. */

function card() {
  let done = true;
  const drawn: { into: THREE.WebGLRenderTarget | null; rows: [number, number]; keeps: boolean }[] = [];
  const gl = { fenceSync: () => ({}), flush() {}, isContextLost: () => false, getSyncParameter: () => (done ? 1 : 0), deleteSync() {}, SIGNALED: 1 };
  let into: THREE.WebGLRenderTarget | null = null;
  const renderer = {
    autoClear: true,
    getContext: () => gl,
    setRenderTarget: (target: THREE.WebGLRenderTarget | null) => void (into = target),
    render: () => void drawn.push({ into, rows: into ? [into.scissor.y, into.scissor.y + into.scissor.w] : [0, 0], keeps: !renderer.autoClear }),
  };
  return { renderer: renderer as never, drawn, busy: (is: boolean) => void (done = !is) };
}

describe("the sheet of what falls straight on everything", () => {
  const camera = new THREE.Camera();

  it("is drawn strip by strip over all of its rows, the next once the card has the last, and is there with the last of them", () => {
    const { renderer, drawn, busy } = card(), sheet = fallenSheet(renderer, {}, camera);
    sheet.sized(512, 640);
    expect([sheet.there(), sheet.due()]).toEqual([false, true]);
    expect(sheet.draw(false)).toBe(false);
    busy(true);
    expect(sheet.draw(false)).toBe(false);
    expect(drawn).toHaveLength(1);
    busy(false);
    const last = Array.from({ length: STRIPS - 1 }, () => sheet.draw(false));
    expect(last).toEqual([...Array(STRIPS - 2).fill(false), true]);
    expect([sheet.there(), sheet.due(), sheet.draw(false)]).toEqual([true, false, false]);
    expect(drawn[0].rows[0]).toBe(0);
    expect(drawn.at(-1)!.rows[1]).toBe(640);
    drawn.slice(1).forEach((one, i) => expect(one.rows[0]).toBe(drawn[i].rows[1]));
    expect(drawn.every(({ keeps }) => keeps)).toBe(true);
  });

  it("is drawn anew when the sun comes or goes or something is moved, and stays what it was until then", () => {
    const { renderer, drawn } = card(), sheet = fallenSheet(renderer, {}, camera);
    sheet.sized(64, 64);
    sheet.sun(true);
    expect(sheet.draw(true)).toBe(true);
    sheet.sun(true);
    expect(sheet.due()).toBe(false);
    sheet.sun(false);
    expect([sheet.there(), sheet.due()]).toEqual([true, true]);
    sheet.draw(true);
    sheet.anew();
    expect(sheet.draw(true)).toBe(true);
    expect(drawn).toHaveLength(3);
  });
});

describe("pictures of a quarter of the dots", () => {
  const made = () => {
    const ran: (THREE.WebGLRenderTarget | null)[] = [], drew: string[] = [];
    const eye = { value: new THREE.Vector3() }, room = new THREE.Scene(), flat = new THREE.Group(), camera = new THREE.PerspectiveCamera();
    const pictures = quarterPictures({ run: (_, into) => void ran.push(into), draw: () => void drew.push(flat.visible ? "all" : "room"), over: () => void drew.push("flat") }, eye);
    return { pictures, ran, drew, room, flat, camera, follows: new THREE.RawShaderMaterial() };
  };

  it("go to their places in the picture at rest without a gap, and leave the camera as it was", () => {
    const { pictures, drew, room, flat, camera, follows } = made(), before = camera.projectionMatrix.clone(), places: number[][] = [];
    const into = new THREE.WebGLRenderTarget(301, 200);
    pictures.rest(camera, into, [[301, 200]], { room, flat, follows }, () => void places.push(into.viewport.toArray()));
    expect(places).toEqual([[0, 0, 151, 100], [151, 0, 151, 100], [0, 100, 151, 100], [151, 100, 151, 100]]);
    expect(drew).toEqual(Array(4).fill(["room", "flat"]).flat());
    expect(camera.projectionMatrix.equals(before)).toBe(true);
  });

  it("are kept for a walk and for one at rest, and thrown away with their window", () => {
    const { pictures, camera } = made(), drawn = [[300, 200], [150, 100]] as const, gone = vi.fn();
    const walked = (dots: readonly [number, number], all: readonly (readonly [number, number])[] = drawn) => {
      const met: THREE.WebGLRenderTarget[] = [];
      pictures.walk(camera, dots, all, { mirror: false, tall: 1 }, (into) => void met.push(into));
      return met[0];
    };
    const one = walked([300, 200]), other = walked([150, 100]);
    one.addEventListener("dispose", gone);
    expect(walked([300, 200])).toBe(one);
    expect(other).not.toBe(one);
    walked([400, 300], [[400, 300], [150, 100]]);
    expect(gone).toHaveBeenCalledTimes(1);
    expect(walked([150, 100])).toBe(other);
  });

  it("do not write over what a dull floor mirrored on the walk before it is drawn elsewhere", () => {
    const { pictures, ran, room, flat, camera, follows } = made(), size = [300, 200] as const;
    pictures.walk(camera, size, [size], { mirror: false, tall: 1 }, () => undefined);
    const soft = ran.at(-1)!;
    expect(pictures.seen.uDull.value).toBe(soft.texture);
    ran.length = 0;
    pictures.rest(camera, new THREE.WebGLRenderTarget(...size), [size], { room, flat, follows }, () => undefined);
    expect(ran[0]).not.toBe(soft);
    expect(pictures.seen.uDull.value).toBe(ran[0]!.texture);
    expect(ran.slice(1)).toEqual([soft, soft, soft, soft]);
  });
});

describe("the first use of a program", () => {
  afterEach(() => vi.useRealTimers());

  it("waits for a visitor on their way, for good where it is one of the picture at rest", async () => {
    vi.useFakeTimers();
    const { renderer, drawn } = card();
    let walks = true;
    const uses = usesOf(renderer, new THREE.Camera(), new THREE.MeshBasicMaterial(), { leads: () => false, moves: () => walks, gone: () => false, edges: () => 4 });
    const plain = new THREE.RawShaderMaterial();
    const [walked, rest] = [uses.use(plain, 1), uses.use(plain, 2)];
    await vi.advanceTimersByTimeAsync(1000);
    expect(drawn).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(400);
    await walked;
    expect(drawn).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(drawn).toHaveLength(1);
    walks = false;
    await vi.advanceTimersByTimeAsync(400);
    await rest;
    expect(drawn).toHaveLength(2);
  });
});
