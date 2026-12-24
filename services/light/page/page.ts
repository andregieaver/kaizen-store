// A page with one of the rooms of `looks.json` and nothing else, for pictures of the photoreal look (`draw.mjs`): the store's own room, its
// light beside it under lights/<room>/. ?room=<name>, and for one view its own choices as JSON in ?more=.
import { createRoom } from "@/lib/showroom/room";

import type { Looks } from "../jobs";

const asked = new URLSearchParams(location.search);
const { shows, rooms } = (await (await fetch("looks.json")).json()) as Looks;
const name = asked.get("room") ?? "gallery-canvas";
const { show, choices } = rooms[name];
const hung = shows[show];
const canvas = document.querySelector("canvas")!;
/** A work's picture, without the frame a museum photographed it in. */
async function pictureOf({ image, inside }: (typeof hung.works)[number]): Promise<string> {
  const file = `pictures/${image}.webp`;
  if (!inside) return file;
  const whole = await createImageBitmap(await (await fetch(file)).blob());
  const [left, top, right, foot] = [inside[0] * whole.width, inside[1] * whole.height, inside[2] * whole.width, inside[3] * whole.height].map(Math.round);
  const cut = new OffscreenCanvas(right - left, foot - top);
  cut.getContext("2d")!.drawImage(whole, -left, -top);
  return URL.createObjectURL(await cut.convertToBlob());
}
const pictures = await Promise.all(hung.works.map(pictureOf));
const heard: string[] = [];
const when: [string, number][] = [];
const room = createRoom(canvas, {
  works: hung.works.map((work, i) => ({ ...work, key: `w${i}`, sizes: [1000], src: () => pictures[i] })),
  name: hung.name,
  line: hung.line,
  fonts: { display: "serif", body: "sans-serif" },
  options: { count: hung.works.length, quality: "high", ...choices, ...JSON.parse(asked.get("more") ?? "{}") },
  light: new URL(`lights/${asked.get("light") ?? name}`, location.href).href,
  onLight: (state: string) => {
    heard.push(state);
    when.push([state, Math.round(performance.now())]);
  },
  sticker: { text: "Sold", colour: "#b3382c" },
} as never);
when.push(["made", Math.round(performance.now())]);
void room.ready.then(() => when.push(["ready", Math.round(performance.now())]));

/** One picture of a walk: what is on the canvas in the moment the visitor comes to a place. */
const passing = (pose: object) =>
  new Promise<string>((done) => {
    void room.stand(pose as never, { instant: true });
    requestAnimationFrame(() => done(canvas.toDataURL("image/png")));
  });

/** Stands somewhere, or stays (no pose), waits until so many pictures have been added up, and hands over what is on the canvas. */
const take = (pose: object | null, samples: number) =>
  new Promise<object>((done) => {
    if (pose) void room.stand(pose as never, { instant: true });
    const look = () => {
      const { photo } = room.describe();
      if (!photo || photo.samples < Math.min(samples, photo.of)) return requestAnimationFrame(look);
      // A picture is on the canvas only in the frame that draws it: so the room shows it once more, and right after that it is taken. Asked for
      // between two frames: within one the room's own turn may still be to come, and then its next one comes after the taking.
      setTimeout(() => {
        room.redraw();
        requestAnimationFrame(() => done({ picture: canvas.toDataURL("image/png"), samples: photo.samples }));
      });
    };
    requestAnimationFrame(look);
  });
/**
 * So many seconds of the clock later: what somebody sees who has stayed, or has come so much further on their way from `start` to `pose` meanwhile. The room is drawn ten times for each of those
 * seconds, for the sun comes and goes a little with each picture.
 */
const later = async (seconds: number, pose: Record<string, number>, start: Record<string, number> | null, share: number, step: number) => {
  let picture = "";
  for (let i = 1, steps = Math.max(1, Math.round(seconds * 10)); i <= steps; i += 1) {
    (window as unknown as { past: number }).past += seconds / steps;
    const there = (key: string) => start![key] + (pose[key] - start![key]) * (share + (step * i) / steps);
    picture = start ? await passing(Object.fromEntries(Object.keys(pose).map((key) => [key, there(key)]))) : ((await take(null, 0)) as { picture: string }).picture;
  }
  return picture;
};
Object.assign(window, { room, heard, when, passing, take, later });
