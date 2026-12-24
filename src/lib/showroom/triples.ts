// Places and ways in a room are three numbers each, and this is how they are reckoned with: here once, for the room's own pieces (`solid.ts`) and for what breaks its box (`breaks.ts`).

import type { Triple } from "./options";

export const plus = (a: Triple, b: Triple, k = 1): Triple => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const times = (a: Triple, k: number): Triple => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Triple, b: Triple) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Triple, b: Triple): Triple => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const long = (a: Triple): number => Math.hypot(a[0], a[1], a[2]);
