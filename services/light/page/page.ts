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
const heard: string[] = [];
const when: [string, number][] = [];
const room = createRoom(canvas, {
  works: hung.works.map((work, i) => ({ ...work, key: `w${i}`, sizes: [1000], src: () => `pictures/${work.image}.webp` })),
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
      // between two frames: from within one, this page's turn in the next could come before the room's, and the canvas would be empty.
      setTimeout(() => {
        room.redraw();
        requestAnimationFrame(() => done({ picture: canvas.toDataURL("image/png"), samples: photo.samples }));
      });
    };
    requestAnimationFrame(look);
  });
Object.assign(window, { room, heard, when, passing, take });
