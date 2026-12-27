// webp.mjs <in.png> <out.webp> <quality> : a photograph as the store serves it, as WebP, its colours halved with care for thin edges: orange leaves before a white sky (D1080).
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
// It is there because the store's own pictures are made with it; nothing here asks for it itself.
const sharp = createRequire(`${root}/node_modules/.pnpm/node_modules/none.js`)("sharp");
const [from, to, quality] = process.argv.slice(2);
const { width, height, size } = await sharp(await readFile(from)).webp({ quality: Number(quality), effort: 6, smartSubsample: true }).toFile(to);
console.log(to, width, height, size);
