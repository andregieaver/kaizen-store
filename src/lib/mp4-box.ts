/**
 * What a presenter's MP4 holds beside its picture and sound (D1004, `docs/courses.md` C3b.3), read and written without touching either:
 * the subtitles Azure embeds (a `tx3g` or `wvtt` text track), read out as timed cues for the captions and for the second each slide turns
 * at, and the AI Act's machine-readable mark (Art. 50(2)): the same XMP packet AI pictures and narrations carry, in the top-level `uuid`
 * box Adobe's XMP specification names for MP4, appended at the end so no offset in the file moves. Pure. (ISO/IEC 14496-12: a box is a
 * 32-bit size, a four-letter type and its data; size 1 means a 64-bit size follows, size 0 that it runs to the end of the file.)
 */

/** A caption: when it starts and ends, in seconds, and its words. */
export type Cue = { start: number; end: number; text: string };

/** XMP's box in an MP4: a `uuid` box with this id (Adobe XMP specification, part 3). */
const XMP_UUID = Uint8Array.of(0xbe, 0x7a, 0xcf, 0xcb, 0x97, 0xa9, 0x42, 0xe8, 0x9c, 0x71, 0x99, 0x94, 0x91, 0xe3, 0xaf, 0xac);

type Box = { type: string; start: number; data: number; end: number };

const u32 = (b: Uint8Array, at: number) => ((b[at] << 24) >>> 0) + (b[at + 1] << 16) + (b[at + 2] << 8) + b[at + 3];
const u64 = (b: Uint8Array, at: number) => u32(b, at) * 2 ** 32 + u32(b, at + 4);
const u16 = (b: Uint8Array, at: number) => (b[at] << 8) + b[at + 1];
const typeAt = (b: Uint8Array, at: number) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);

/** The boxes between `from` and `to`, in order; a box that runs past `to` ends the list. */
function boxes(b: Uint8Array, from: number, to: number): Box[] {
  const out: Box[] = [];
  let at = from;
  while (at + 8 <= to) {
    let size = u32(b, at);
    let data = at + 8;
    if (size === 1) {
      if (at + 16 > to) break;
      size = u64(b, at + 8);
      data = at + 16;
    } else if (size === 0) size = to - at;
    if (size < data - at || at + size > to) break;
    out.push({ type: typeAt(b, at + 4), start: at, data, end: at + size });
    at += size;
  }
  return out;
}

const child = (b: Uint8Array, box: Box, type: string) => boxes(b, box.data, box.end).find((c) => c.type === type) ?? null;
const path = (b: Uint8Array, box: Box | null, ...types: string[]) => types.reduce<Box | null>((at, type) => (at ? child(b, at, type) : null), box);

/** A track's samples: where each is in the file and when it plays, in the track's time scale. */
function samples(b: Uint8Array, stbl: Box): { offset: number; size: number; time: number; duration: number }[] | null {
  const stts = child(b, stbl, "stts");
  const stsz = child(b, stbl, "stsz");
  const stsc = child(b, stbl, "stsc");
  const stco = child(b, stbl, "stco") ?? child(b, stbl, "co64");
  if (!stts || !stsz || !stsc || !stco) return null;
  // Sizes.
  const fixed = u32(b, stsz.data + 4);
  const count = u32(b, stsz.data + 8);
  if (count > 100_000) return null;
  const sizes = Array.from({ length: count }, (_, i) => (fixed > 0 ? fixed : u32(b, stsz.data + 12 + i * 4)));
  // Times.
  const times: { time: number; duration: number }[] = [];
  let clock = 0;
  for (let e = 0, n = u32(b, stts.data + 4); e < n && times.length < count; e++) {
    const run = u32(b, stts.data + 8 + e * 8);
    const delta = u32(b, stts.data + 12 + e * 8);
    for (let i = 0; i < run && times.length < count; i++) {
      times.push({ time: clock, duration: delta });
      clock += delta;
    }
  }
  // Offsets: each chunk's samples follow one another from the chunk's offset.
  const wide = stco.type === "co64";
  const chunks = u32(b, stco.data + 4);
  const chunkAt = (i: number) => (wide ? u64(b, stco.data + 8 + i * 8) : u32(b, stco.data + 8 + i * 4));
  const runs = Array.from({ length: u32(b, stsc.data + 4) }, (_, e) => ({ first: u32(b, stsc.data + 8 + e * 12), per: u32(b, stsc.data + 12 + e * 12) }));
  const out: { offset: number; size: number; time: number; duration: number }[] = [];
  let sample = 0;
  for (let chunk = 1; chunk <= chunks && sample < count; chunk++) {
    const run = [...runs].reverse().find((r) => r.first <= chunk);
    if (!run) return null;
    let offset = chunkAt(chunk - 1);
    for (let i = 0; i < run.per && sample < count; i++, sample++) {
      out.push({ offset, size: sizes[sample], time: times[sample]?.time ?? 0, duration: times[sample]?.duration ?? 0 });
      offset += sizes[sample];
    }
  }
  return out;
}

const decoder = new TextDecoder("utf-8");
const utf16 = new TextDecoder("utf-16be");

/** A `tx3g` sample's words: a 16-bit length, then UTF-8 (or UTF-16 after its byte order mark). */
function tx3gText(b: Uint8Array, at: number, size: number): string {
  if (size < 2) return "";
  const length = Math.min(u16(b, at), size - 2);
  const text = b.subarray(at + 2, at + 2 + length);
  return text[0] === 0xfe && text[1] === 0xff ? utf16.decode(text.subarray(2)) : decoder.decode(text);
}

/** A `wvtt` sample's words: its cues' `payl` boxes, one line each. */
function wvttText(b: Uint8Array, at: number, size: number): string {
  return boxes(b, at, at + size)
    .filter((box) => box.type === "vttc")
    .map((cue) => path(b, cue, "payl"))
    .filter((payl): payl is Box => payl !== null)
    .map((payl) => decoder.decode(b.subarray(payl.data, payl.end)))
    .join("\n");
}

/** Seconds, rounded to the millisecond. */
const ms = (seconds: number) => Math.round(seconds * 1000) / 1000;

/**
 * The captions a video carries in its first text track (`tx3g`, as MP4 subtitles are muxed, or `wvtt`), in order, empty ones (the gaps)
 * dropped; an empty list when it has none or the file cannot be read.
 */
export function mp4TextCues(bytes: Uint8Array): Cue[] {
  try {
    const top = boxes(bytes, 0, bytes.length);
    const moov = top.find((box) => box.type === "moov");
    if (!moov) return [];
    const mvhd = child(bytes, moov, "mvhd");
    const movieScale = mvhd ? u32(bytes, mvhd.data + (bytes[mvhd.data] === 1 ? 20 : 12)) : 0;
    for (const trak of boxes(bytes, moov.data, moov.end).filter((box) => box.type === "trak")) {
      const mdia = child(bytes, trak, "mdia");
      const hdlr = mdia && child(bytes, mdia, "hdlr");
      const mdhd = mdia && child(bytes, mdia, "mdhd");
      const stbl = path(bytes, mdia, "minf", "stbl");
      const stsd = stbl && child(bytes, stbl, "stsd");
      if (!hdlr || !mdhd || !stbl || !stsd) continue;
      const handler = typeAt(bytes, hdlr.data + 8);
      if (handler !== "sbtl" && handler !== "text" && handler !== "subt") continue;
      const entry = boxes(bytes, stsd.data + 8, stsd.end)[0];
      const kind = entry?.type;
      if (kind !== "tx3g" && kind !== "wvtt") continue;
      const scale = u32(bytes, mdhd.data + (bytes[mdhd.data] === 1 ? 20 : 12));
      if (!scale) continue;
      // An edit list that begins with an empty edit starts the track later in the movie.
      const elst = path(bytes, trak, "edts", "elst");
      let shift = 0;
      if (elst && movieScale && u32(bytes, elst.data + 4) > 0) {
        const wide = bytes[elst.data] === 1;
        const duration = wide ? u64(bytes, elst.data + 8) : u32(bytes, elst.data + 8);
        const mediaTime = wide ? u64(bytes, elst.data + 16) : u32(bytes, elst.data + 12);
        if (mediaTime === (wide ? 2 ** 64 - 1 : 0xffffffff)) shift = duration / movieScale;
      }
      const list = samples(bytes, stbl);
      if (!list) continue;
      return list
        .filter((s) => s.offset + s.size <= bytes.length)
        .map((s) => ({
          start: ms(shift + s.time / scale),
          end: ms(shift + (s.time + s.duration) / scale),
          text: (kind === "tx3g" ? tx3gText(bytes, s.offset, s.size) : wvttText(bytes, s.offset, s.size)).replace(/\s+/g, " ").trim(),
        }))
        .filter((cue) => cue.text.length > 0);
    }
    return [];
  } catch {
    return [];
  }
}

const encoder = new TextEncoder();

/** The XMP packet as XMP writes it into a file: in an `xpacket` wrapper, read-only. */
const xpacket = (xmp: string) => `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>${xmp}<?xpacket end="r"?>`;

/**
 * The video with the XMP packet in a `uuid` box at its end (any XMP box it had is left; the new one is read first): no offset in it moves,
 * so its tracks play as before. A last box that ran to the end of the file (size 0) is given its size first.
 */
export function withMp4Xmp(bytes: Uint8Array, xmp: string): Uint8Array {
  const top = boxes(bytes, 0, bytes.length);
  if (top.length === 0 || top[top.length - 1].end !== bytes.length) throw new Error("Not an MP4 file this can mark.");
  const packet = encoder.encode(xpacket(xmp));
  const size = 8 + XMP_UUID.length + packet.length;
  const out = new Uint8Array(bytes.length + size);
  out.set(bytes);
  const last = top[top.length - 1];
  if (u32(out, last.start) === 0) {
    const length = last.end - last.start;
    if (length >= 2 ** 32) throw new Error("Not an MP4 file this can mark.");
    out.set([(length >>> 24) & 0xff, (length >>> 16) & 0xff, (length >>> 8) & 0xff, length & 0xff], last.start);
  }
  const at = bytes.length;
  out.set([(size >>> 24) & 0xff, (size >>> 16) & 0xff, (size >>> 8) & 0xff, size & 0xff], at);
  out.set(encoder.encode("uuid"), at + 4);
  out.set(XMP_UUID, at + 8);
  out.set(packet, at + 8 + XMP_UUID.length);
  return out;
}

/** The digital source type the video's last XMP box names (IPTC's `DigitalSourceType`), or null. */
export function mp4XmpSourceType(bytes: Uint8Array): string | null {
  const xmp = boxes(bytes, 0, bytes.length)
    .filter((box) => box.type === "uuid" && box.end - box.data >= 16 && XMP_UUID.every((v, i) => bytes[box.data + i] === v))
    .pop();
  if (!xmp) return null;
  const text = decoder.decode(bytes.subarray(xmp.data + 16, xmp.end));
  return /<Iptc4xmpExt:DigitalSourceType>([^<]+)<\/Iptc4xmpExt:DigitalSourceType>/.exec(text)?.[1] ?? null;
}
