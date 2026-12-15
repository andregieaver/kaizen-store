import { describe, expect, it } from "vitest";

import { aiAudioMarks, id3Frames, joinMp3, withAiId3, withoutId3 } from "./mp3-id3";

/** A stand-in for MPEG audio: frames' sync bytes and some data (the tag never reads the audio). */
const audio = (fill: number, length = 64) => Uint8Array.from({ length }, (_, i) => (i === 0 ? 0xff : i === 1 ? 0xf3 : fill));

/** An ID3v2.3 tag of `size` bytes of frames (zeros), as a model's file might begin. */
const oldTag = (size: number) => Uint8Array.of(0x49, 0x44, 0x33, 3, 0, 0, 0, 0, (size >> 7) & 0x7f, size & 0x7f, ...new Uint8Array(size));
const v1Tag = () => Uint8Array.of(0x54, 0x41, 0x47, ...new Uint8Array(125));

/** The words `src/server/ai-pictures.ts` gives the tag: IPTC's source type and an XMP packet (any text: the tag only carries it). */
const MADE = "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia";
const XMP = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><Iptc4xmpExt:DigitalSourceType>${MADE}</Iptc4xmpExt:DigitalSourceType></x:xmpmeta>`;
const tag = { title: "Leksjon 1: Hvorfor kaffe?", sourceType: MADE, xmp: XMP };

describe("the narrations' ID3 tag (D1001, AI Act Art. 50(2))", () => {
  it("says the file is made by AI, in the TXXX frame and the XMP packet the pictures carry, and keeps the audio byte for byte", () => {
    const mp3 = audio(7);
    const marked = withAiId3(mp3, tag);
    expect(Array.from(marked.subarray(0, 4))).toEqual([0x49, 0x44, 0x33, 4]);
    expect(Array.from(marked.subarray(marked.length - mp3.length))).toEqual(Array.from(mp3));
    expect(aiAudioMarks(marked)).toEqual({ sourceType: "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia", xmp: XMP });
    expect(id3Frames(marked)?.map((f) => f.id)).toEqual(["TIT2", "TXXX", "PRIV"]);
    const title = id3Frames(marked)![0].data;
    expect(title[0]).toBe(3);
    expect(new TextDecoder().decode(title.subarray(1))).toBe("Leksjon 1: Hvorfor kaffe?");
  });

  it("drops a tag the file had, at its start or its end, and marks a marked file once", () => {
    const mp3 = audio(9);
    const tagged = Uint8Array.from([...oldTag(300), ...mp3, ...v1Tag()]);
    expect(Array.from(withoutId3(tagged))).toEqual(Array.from(mp3));
    const once = withAiId3(tagged, tag);
    expect(Array.from(withAiId3(once, tag))).toEqual(Array.from(once));
    expect(Array.from(withoutId3(once))).toEqual(Array.from(mp3));
  });

  it("joins pieces as one file, each piece's own tags dropped", () => {
    const a = audio(1, 10);
    const b = audio(2, 12);
    expect(Array.from(joinMp3([Uint8Array.from([...oldTag(20), ...a]), b]))).toEqual([...a, ...b]);
  });

  it("finds no marks in a file without a tag", () => {
    expect(id3Frames(audio(3))).toBeNull();
    expect(aiAudioMarks(audio(3))).toEqual({ sourceType: null, xmp: null });
  });
});
