// What a photoreal room will need, fetched while the visitor is still at its door (D1080): once Enter is pressed, nothing has to come first that could have been there. Loaded by the door alone
// (`showroom-ahead.ts`), when it is near and the page has nothing left to do. Whoever adds a file to the look or to a photographed garden adds it here: `early.test.ts` reads what they ask for.

import { roomChoices } from "../showroom";
import type { ShowroomLook } from "../showroom-choices";
import { ahead } from "./files";
import { openingOptions } from "./opening";
import { PHOTO_BASE, PHOTOGRAPHED_BASE, type RoomOptions } from "./options";
import { FLOOR_SCANS, glazed, litSheets, madeOf, photoLook, scanFor } from "./photo-look";
import { OUTDOORS_OF } from "./photographed/outdoors";
import { picturesOf } from "./photographed/places";

/** What every terrace is laid of (`createTerrace`). */
const TERRACE = ["slabs.webp", "slabs-h.webp", "leaves.webp", "shades.webp", "grass.webp"];

/** The files this room is drawn with here, the first wanted first. `light`: where its light lies. `most`: how many dots a side of a picture may have on this device's graphics card. */
export function filesOf(options: RoomOptions, light: string, most: number): string[] {
  const look = photoLook(options), { sun, mood } = { sun: look.sun[1] > 0, mood: options.mood };
  const materials = [scanFor(options.floor, madeOf(options).floor.tone).file, "oak.webp"];
  if (options.bench === "leather") materials.push("bench.webp");
  if (options.bench === "oak") materials.push(FLOOR_SCANS.oak.file);
  if (sun) materials.push("sky-disc.bin");
  if (mood !== "spotlight") materials.push("clouds.webp");
  const files = [`${light}/room.json`, ...litSheets(look).flatMap((name) => [`${light}/${name}-low.webp`, `${light}/${name}.webp`]), ...new Set(materials.map((file) => PHOTO_BASE + file))];
  if (options.outside === "drawn" || !glazed(options)) return files;
  const own = `${PHOTOGRAPHED_BASE}${options.outside}/`, { folder, fine, horizon } = picturesOf(options.outside, most), { ground, lawn } = OUTDOORS_OF[options.outside];
  const garden = [fine, `${folder}behind.webp`, `${folder}mattes.webp`, "shape.bin", ...(ground ? [ground] : []), ...(horizon ? [horizon] : [])].map((file) => own + file);
  return [...files, ...garden, ...[...TERRACE, ...(lawn ? [lawn] : [])].map((file) => `${PHOTOGRAPHED_BASE}terrace/${file}`)];
}

/** How many dots a side of a picture may have on this device's graphics card, or null where there is none, or none that can add light up: such a device has the ordinary look. */
function cardHere(): number | null {
  const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  const names = gl.getExtension("WEBGL_debug_renderer_info"), card = names ? String(gl.getParameter(names.UNMASKED_RENDERER_WEBGL)) : "";
  const adds = gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float");
  const most = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
  // A page may have only so many of these at once.
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return adds && !/swiftshader|llvmpipe|basic render/i.test(card) ? most : null;
}

/** Fetches it all, behind whatever the page itself still fetches; and the engine's code last, for reading that takes the processor a moment. `code`: the room's own script, which the door asks for. */
export async function early(look: ShowroomLook, works: number, light: string, code: () => Promise<unknown>): Promise<void> {
  const most = cardHere();
  if (most === null) return;
  code().catch(() => undefined); // the press asks again
  // Until its light is worked out a room has the ordinary look, however long that takes.
  if (!(await ahead(`${light}/done.json`))) return;
  const options = openingOptions({ works: Array(works).fill(null), options: roomChoices(look, works) });
  const files = filesOf(options, light, most).map((file) => ahead(new URL(file, document.baseURI).href));
  await Promise.all([files[0], import("./room"), import("./photo"), import("./solid"), import("./light-map")]);
  if (glazed(options)) await (options.outside === "drawn" ? import("./garden") : import("./photographed/garden"));
}
