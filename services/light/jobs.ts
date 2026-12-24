// jobs.ts <looks.json> <jobs.json> [room]... : what the tracer is asked for the rooms of a list like `looks.json` beside this file, all or those
// named, worked out with the store's own code. Bundled and run by the workflow that installs the tracer (D1080, `docs/showroom.md`).
import { readFileSync, writeFileSync } from "node:fs";

import { jobOf } from "@/lib/showroom/light-job";
import type { RoomChoices } from "@/lib/showroom/options";

/**
 * Shows (works from public collections, their pictures and sizes) and the rooms they hang in, each with an owner's choices. `inside`: a museum has photographed the painting in a frame of its
 * own, and only this part of the file is paint: its left, its top, its right and its foot, as shares of the file.
 */
export interface Looks {
  shows: Record<string, { name: string; line: string; works: { title: string; lines: string[]; width: number; height: number; image: string; bare?: boolean; inside?: [number, number, number, number] }[] }>;
  rooms: Record<string, { show: string; choices: RoomChoices }>;
}

const [from, to, ...names] = process.argv.slice(2);
const { shows, rooms } = JSON.parse(readFileSync(from, "utf8")) as Looks;
const chosen = names.length > 0 ? names : Object.keys(rooms);
writeFileSync(to, JSON.stringify(Object.fromEntries(chosen.map((name) => [name, jobOf(shows[rooms[name].show].works, rooms[name].choices)]))));
