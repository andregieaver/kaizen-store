/**
 * An ID3v2.4 tag at the start of an MP3 file, written without touching its audio (D1001, AI Act Art. 50(2), `docs/ai-act.md`): a narration
 * says in a machine-readable way that a model made it, as AI pictures do in their XMP. The tag holds the title (`TIT2`), IPTC's digital
 * source type as a user text (`TXXX` "DigitalSourceType") and the same XMP packet the pictures carry, in the private frame Adobe's XMP
 * specification names for MP3 (`PRIV` owned by "XMP"). Any tag the file had before is dropped. Pure. (ID3v2.4: a ten-byte header with
 * a syncsafe size, frames of a four-letter id, a syncsafe size, two flag bytes and the data; text in UTF-8, encoding byte 3.)
 */

const UTF8 = 3;
const encoder = new TextEncoder();

/** A number in four syncsafe bytes (seven bits each), as ID3v2.4 writes sizes. */
function syncsafe(n: number): number[] {
  if (!(Number.isInteger(n) && n >= 0 && n < 2 ** 28)) throw new Error("An ID3 size out of range.");
  return [(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f];
}

const readSyncsafe = (bytes: Uint8Array, at: number) => (bytes[at] << 21) | (bytes[at + 1] << 14) | (bytes[at + 2] << 7) | bytes[at + 3];

function frame(id: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(10 + data.length);
  for (let i = 0; i < 4; i++) out[i] = id.charCodeAt(i);
  out.set(syncsafe(data.length), 4);
  out.set(data, 10);
  return out;
}

const concat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

const textFrame = (id: string, text: string) => frame(id, concat([Uint8Array.of(UTF8), encoder.encode(text)]));
const userText = (description: string, value: string) => frame("TXXX", concat([Uint8Array.of(UTF8), encoder.encode(description), Uint8Array.of(0), encoder.encode(value)]));
const privateFrame = (owner: string, data: Uint8Array) => frame("PRIV", concat([encoder.encode(owner), Uint8Array.of(0), data]));

/** The audio without an ID3v2 tag at its start or an ID3v1 tag at its end. */
export function withoutId3(mp3: Uint8Array): Uint8Array {
  let start = 0;
  if (mp3.length >= 10 && mp3[0] === 0x49 && mp3[1] === 0x44 && mp3[2] === 0x33) {
    const footer = (mp3[5] & 0x10) !== 0 ? 10 : 0;
    start = Math.min(mp3.length, 10 + readSyncsafe(mp3, 6) + footer);
  }
  let end = mp3.length;
  if (end - start >= 128 && mp3[end - 128] === 0x54 && mp3[end - 127] === 0x41 && mp3[end - 126] === 0x47) end -= 128;
  return mp3.subarray(start, end);
}

/** MP3 audio pieces as one file: each piece's own tags dropped, the frames one after another (MPEG audio frames stand alone). */
export function joinMp3(pieces: readonly Uint8Array[]): Uint8Array {
  return concat(pieces.map(withoutId3));
}

export type AiAudioTag = { title: string; sourceType: string; xmp: string };

/** The file with an ID3v2.4 tag that names it and says a model made it, its audio byte for byte. */
export function withAiId3(mp3: Uint8Array, tag: AiAudioTag): Uint8Array {
  const frames = concat([textFrame("TIT2", tag.title.slice(0, 200)), userText("DigitalSourceType", tag.sourceType), privateFrame("XMP", encoder.encode(tag.xmp))]);
  const header = Uint8Array.of(0x49, 0x44, 0x33, 4, 0, 0, ...syncsafe(frames.length));
  return concat([header, frames, withoutId3(mp3)]);
}

export type Id3Frame = { id: string; data: Uint8Array };

/** The frames of the ID3v2.4 tag at the file's start, or null when it has none (for tests and a check of a stored file). */
export function id3Frames(mp3: Uint8Array): Id3Frame[] | null {
  if (mp3.length < 10 || mp3[0] !== 0x49 || mp3[1] !== 0x44 || mp3[2] !== 0x33 || mp3[3] !== 4) return null;
  const end = Math.min(mp3.length, 10 + readSyncsafe(mp3, 6));
  const frames: Id3Frame[] = [];
  let at = 10;
  while (at + 10 <= end && mp3[at] !== 0) {
    const id = String.fromCharCode(...mp3.subarray(at, at + 4));
    const size = readSyncsafe(mp3, at + 4);
    if (at + 10 + size > end) return null;
    frames.push({ id, data: mp3.subarray(at + 10, at + 10 + size) });
    at += 10 + size;
  }
  return frames;
}

/** A tag's digital source type and XMP packet, as `withAiId3()` wrote them; nulls for what the file does not carry. */
export function aiAudioMarks(mp3: Uint8Array): { sourceType: string | null; xmp: string | null } {
  const decoder = new TextDecoder();
  let sourceType: string | null = null;
  let xmp: string | null = null;
  for (const f of id3Frames(mp3) ?? []) {
    const zero = f.data.indexOf(0, f.id === "TXXX" ? 1 : 0);
    if (zero < 0) continue;
    if (f.id === "TXXX" && f.data[0] === UTF8 && decoder.decode(f.data.subarray(1, zero)) === "DigitalSourceType") sourceType = decoder.decode(f.data.subarray(zero + 1));
    if (f.id === "PRIV" && decoder.decode(f.data.subarray(0, zero)) === "XMP") xmp = decoder.decode(f.data.subarray(zero + 1));
  }
  return { sourceType, xmp };
}
