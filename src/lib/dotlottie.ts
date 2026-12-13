/**
 * A `.lottie` file unpacked to the Lottie JSON inside it (D972): the owner's browser does this before uploading, so the site only ever
 * plays plain Lottie JSON with one player. A `.lottie` is a zip: a manifest and the animations (`animations/` in version 1, `a/` in
 * version 2), with their pictures beside them (`images/`, `i/`), which are put inside the JSON as data addresses. Read with the browser's
 * own `DecompressionStream`, so no zip library is loaded. Null when it is not a `.lottie` this can read.
 */

type Entry = { name: string; method: number; size: number; offset: number };

const SIGNATURE = { local: 0x04034b50, central: 0x02014b50, end: 0x06054b50 } as const;

/** The zip's files, from its central directory. */
function entries(bytes: Uint8Array): Entry[] | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The end record is in the last 64 KiB and 22 bytes: its comment can be that long.
  let end = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 0xffff); at--) {
    if (view.getUint32(at, true) === SIGNATURE.end) {
      end = at;
      break;
    }
  }
  if (end < 0) return null;
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const found: Entry[] = [];
  const decode = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== SIGNATURE.central) return null;
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extra = view.getUint16(at + 30, true);
    const comment = view.getUint16(at + 32, true);
    const offset = view.getUint32(at + 42, true);
    found.push({ name: decode.decode(bytes.subarray(at + 46, at + 46 + nameLength)), method, size, offset });
    at += 46 + nameLength + extra + comment;
  }
  return found;
}

/** One file's bytes: stored as is, or deflated. */
async function read(bytes: Uint8Array, entry: Entry): Promise<Uint8Array | null> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (entry.offset + 30 > bytes.length || view.getUint32(entry.offset, true) !== SIGNATURE.local) return null;
  const start = entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true);
  const packed = bytes.subarray(start, start + entry.size);
  if (entry.method === 0) return packed;
  if (entry.method !== 8) return null;
  const stream = new Blob([packed as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const PICTURE_TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml" };

const base64 = (bytes: Uint8Array): string => {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
};

/** The first animation in a `.lottie`, as Lottie JSON with its pictures inside it; null when there is none or it cannot be read. */
export async function unpackDotLottie(file: ArrayBuffer): Promise<unknown> {
  const bytes = new Uint8Array(file);
  const listed = bytes.length >= 22 ? entries(bytes) : null;
  if (!listed) return null;
  const animation = listed.find((entry) => /^(animations|a)\/[^/]+\.json$/.test(entry.name));
  const raw = animation ? await read(bytes, animation) : null;
  if (!raw) return null;
  let doc: { assets?: { p?: string; u?: string; e?: number }[] };
  try {
    doc = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return null;
  }
  for (const asset of doc.assets ?? []) {
    if (!asset.p || asset.e === 1) continue;
    const name = asset.p;
    const picture = listed.find((entry) => /^(images|i)\//.test(entry.name) && entry.name.endsWith(`/${name}`));
    const type = PICTURE_TYPES[name.split(".").pop()?.toLowerCase() ?? ""];
    const data = picture && type ? await read(bytes, picture) : null;
    if (!data || !type) continue;
    asset.u = "";
    asset.p = `data:${type};base64,${base64(data)}`;
    asset.e = 1;
  }
  return doc;
}
