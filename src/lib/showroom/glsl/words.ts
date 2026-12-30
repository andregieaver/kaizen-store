// How the shaders' parts write what the rest of the look counts in (D1080).

import { STUFFS } from "../solid";
import type { Stuff } from "../solid";

/** A stuff's number, as the shader knows it by. */
export const id = (stuff: Stuff) => `${STUFFS.indexOf(stuff)}`;
/** A number as the shader's language wants it: always with a point. */
export const f = (value: number) => value.toFixed(5);

/** Which word of the table in `photo-shaders.ts` says whether a program draws such a stuff at all: the rest are THINGs. */
const DRAWN_BY: Partial<Record<Stuff, string>> = {
  wall: "PAINTED", ceiling: "PAINTED", floor: "UNDER", gap: "HOLLOW", lacquer: "GLOSSY", window: "GLOSSY", pane: "GLOSSY",
  frame: "HUNG", mount: "HUNG", work: "HUNG", side: "HUNG", card: "HUNG", lens: "HUNG", back: "HUNG",
};
/** Whether what is looked at is of one of these stuffs. A program that draws none of them is made without the question, and without what hangs on it. */
export const is = (...stuffs: Stuff[]) => `(${stuffs.map((stuff) => `${DRAWN_BY[stuff] ?? "THING"} && OF == ${id(stuff)}`).join(" || ")})`;
