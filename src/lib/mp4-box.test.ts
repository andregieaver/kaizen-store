import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { mp4TextCues, mp4XmpSourceType, withMp4Xmp } from "./mp4-box";

// A presenter's video (D1004): the captions read from its text track, and the AI mark added without moving a byte of it.

/** A real MP4 with H.264, AAC and three `tx3g` captions, as ffmpeg muxes them (`-c:s mov_text`). */
const FIXTURE = new Uint8Array(readFileSync(join(process.cwd(), "e2e/fixtures/presenter/captions.mp4")));

const enc = new TextEncoder();
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const be16 = (n: number) => [(n >>> 8) & 0xff, n & 0xff];
const join8 = (...parts: (number[] | Uint8Array)[]) => Uint8Array.from(parts.flatMap((p) => [...p]));
const box = (type: string, ...parts: (number[] | Uint8Array)[]) => {
  const data = join8(...parts);
  return join8(be32(8 + data.length), [...enc.encode(type)], data);
};
const zeros = (n: number) => new Array<number>(n).fill(0);

/**
 * A small MP4 by hand: `ftyp`, then `mdat` with the samples, then `moov` with one text track in `kind`, its time scale, an empty edit of
 * `delay` seconds (movie scale 1000), and the samples' offsets as 64-bit when `wide`.
 */
function handMade(samples: { bytes: Uint8Array; duration: number }[], o: { kind: "tx3g" | "wvtt"; scale: number; delay?: number; wide?: boolean }) {
  const ftyp = box("ftyp", [...enc.encode("isom")], be32(0));
  const mdatAt = ftyp.length;
  const mdat = box("mdat", ...samples.map((s) => s.bytes));
  let at = mdatAt + 8;
  const offsets = samples.map((s) => {
    const here = at;
    at += s.bytes.length;
    return here;
  });
  const mvhd = box("mvhd", zeros(12), be32(1000), zeros(84));
  const elst = o.delay ? box("edts", box("elst", zeros(4), be32(2), be32(o.delay * 1000), be32(0xffffffff), be32(0x00010000), be32(0), be32(0), be32(0x00010000))) : new Uint8Array();
  const mdhd = box("mdhd", zeros(12), be32(o.scale), zeros(8));
  const hdlr = box("hdlr", zeros(8), [...enc.encode("sbtl")], zeros(13));
  const stsd = box("stsd", zeros(4), be32(1), box(o.kind, zeros(8)));
  const stts = box("stts", zeros(4), be32(samples.length), ...samples.map((s) => [...be32(1), ...be32(s.duration)]));
  const stsz = box("stsz", zeros(4), be32(0), be32(samples.length), ...samples.map((s) => be32(s.bytes.length)));
  // One sample a chunk.
  const stsc = box("stsc", zeros(4), be32(1), be32(1), be32(1), be32(1));
  const stco = o.wide
    ? box("co64", zeros(4), be32(samples.length), ...offsets.map((n) => [...be32(0), ...be32(n)]))
    : box("stco", zeros(4), be32(samples.length), ...offsets.map((n) => be32(n)));
  const trak = box("trak", elst, box("mdia", mdhd, hdlr, box("minf", box("stbl", stsd, stts, stsz, stsc, stco))));
  return join8(ftyp, mdat, box("moov", mvhd, trak));
}

const tx3g = (text: string) => {
  const bytes = enc.encode(text);
  return join8(be16(bytes.length), bytes);
};
const tx3g16 = (text: string) => {
  const units = [0xfe, 0xff, ...[...text].flatMap((c) => be16(c.charCodeAt(0)))];
  return join8(be16(units.length), units);
};
const wvtt = (text: string) => (text ? box("vttc", box("payl", enc.encode(text))) : box("vtte"));

describe("mp4TextCues", () => {
  it("reads the captions ffmpeg muxes, to the millisecond, words and accents as written", () => {
    expect(mp4TextCues(FIXTURE)).toEqual([
      { start: 0, end: 2.5, text: "Welcome to the lesson on sourdough." },
      { start: 3, end: 5, text: "First, the starter." },
      { start: 5, end: 7.8, text: "Feed it flour and water every day — à la française." },
    ]);
  });

  it("reads tx3g in UTF-8 and UTF-16, drops the empty gaps, and starts a track an empty edit delays later", () => {
    const file = handMade(
      [
        { bytes: tx3g("Hello there."), duration: 1500 },
        { bytes: tx3g(""), duration: 500 },
        { bytes: tx3g16("Næste"), duration: 1000 },
      ],
      { kind: "tx3g", scale: 1000, delay: 2 },
    );
    expect(mp4TextCues(file)).toEqual([
      { start: 2, end: 3.5, text: "Hello there." },
      { start: 4, end: 5, text: "Næste" },
    ]);
  });

  it("reads WebVTT samples (wvtt) and 64-bit offsets", () => {
    const file = handMade(
      [
        { bytes: wvtt("One line\nand another"), duration: 90 },
        { bytes: wvtt(""), duration: 10 },
        { bytes: wvtt("Two"), duration: 50 },
      ],
      { kind: "wvtt", scale: 100, wide: true },
    );
    expect(mp4TextCues(file)).toEqual([
      { start: 0, end: 0.9, text: "One line and another" },
      { start: 1, end: 1.5, text: "Two" },
    ]);
  });

  it("is empty for a file with no text track, a cut-off file, or bytes that are no MP4", () => {
    const silent = join8(box("ftyp", [...enc.encode("isom")], be32(0)), box("moov", box("mvhd", zeros(12), be32(1000), zeros(84))));
    expect(mp4TextCues(silent)).toEqual([]);
    expect(mp4TextCues(FIXTURE.subarray(0, 2000))).toEqual([]);
    expect(mp4TextCues(enc.encode("not a video at all"))).toEqual([]);
    expect(mp4TextCues(new Uint8Array())).toEqual([]);
  });
});

describe("withMp4Xmp", () => {
  const xmp = "<x:xmpmeta><Iptc4xmpExt:DigitalSourceType>http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia</Iptc4xmpExt:DigitalSourceType></x:xmpmeta>";

  it("appends the mark in XMP's uuid box: every byte before it is the video's own, and its captions read the same", () => {
    expect(mp4XmpSourceType(FIXTURE)).toBeNull();
    const marked = withMp4Xmp(FIXTURE, xmp);
    expect(marked.subarray(0, FIXTURE.length)).toEqual(FIXTURE);
    expect(new TextDecoder().decode(marked.subarray(FIXTURE.length + 4, FIXTURE.length + 8))).toBe("uuid");
    expect(mp4XmpSourceType(marked)).toBe("http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia");
    expect(mp4TextCues(marked)).toEqual(mp4TextCues(FIXTURE));
  });

  it("reads the newest mark when a file is marked twice, and sizes a last box that ran to the end", () => {
    const twice = withMp4Xmp(withMp4Xmp(FIXTURE, xmp.replace("trainedAlgorithmicMedia", "other")), xmp);
    expect(mp4XmpSourceType(twice)).toMatch(/trainedAlgorithmicMedia$/);
    const open = join8(box("ftyp", [...enc.encode("isom")], be32(0)), [0, 0, 0, 0, ...enc.encode("mdat"), 1, 2, 3]);
    const marked = withMp4Xmp(open, xmp);
    expect([...marked.subarray(16, 20)]).toEqual(be32(11));
    expect(mp4XmpSourceType(marked)).toMatch(/trainedAlgorithmicMedia$/);
  });

  it("refuses bytes that are no MP4 rather than mark them", () => {
    expect(() => withMp4Xmp(enc.encode("not a video at all"), xmp)).toThrow(/MP4/);
  });
});
