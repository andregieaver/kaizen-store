// How the shaders' parts write what the rest of the look counts in (D1080).

import { STUFFS } from "../solid";
import type { Stuff } from "../solid";

/** A stuff's number, as the shader knows it by. */
export const id = (stuff: Stuff) => `${STUFFS.indexOf(stuff)}`;
/** A number as the shader's language wants it: always with a point. */
export const f = (value: number) => value.toFixed(5);
