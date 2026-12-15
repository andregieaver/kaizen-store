import { describe, expect, it } from "vitest";

import {
  defaultNarrationVoice,
  isNarrationVoice,
  NARRATION_VOICES,
  narrationPieces,
  narrationScript,
  narrationSeconds,
  narrationSsml,
  clockOf,
} from "./narration";
import type { RichTextDoc } from "./rich-text-doc";

const doc: RichTextDoc = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Bønnene" }] },
    { type: "paragraph", content: [{ type: "text", text: "Arabica   og " }, { type: "text", text: "robusta.", marks: [{ type: "bold" }] }] },
    { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Lys brenning" }] }] }] },
    { type: "paragraph" },
  ],
};

describe("lessons read aloud (D1001)", () => {
  it("reads the title, then each heading, paragraph and list item as a line", () => {
    expect(narrationScript(" Kaffe 101 ", doc)).toBe("Kaffe 101\nBønnene\nArabica og robusta.\nLys brenning");
  });

  it("picks the store's language's voice, Bokmål for Norwegian however it is written, and English for a language without voices", () => {
    expect(defaultNarrationVoice("nb-NO").id).toBe("nb-NO-PernilleNeural");
    expect(defaultNarrationVoice("nn").id).toBe("nb-NO-PernilleNeural");
    expect(defaultNarrationVoice("no").id).toBe("nb-NO-PernilleNeural");
    expect(defaultNarrationVoice("sv").id).toBe("sv-SE-SofieNeural");
    expect(defaultNarrationVoice("da-DK").id).toBe("da-DK-ChristelNeural");
    expect(defaultNarrationVoice("en").id).toBe("en-GB-SoniaNeural");
    expect(defaultNarrationVoice("xx").id).toBe("en-GB-SoniaNeural");
    expect(defaultNarrationVoice(null).id).toBe("en-GB-SoniaNeural");
  });

  it("offers only Azure's stock voices, each once, with names the database's check takes", () => {
    const ids = NARRATION_VOICES.map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z]{2}-[A-Z]{2}-[A-Za-z]{2,40}Neural$/);
    expect(isNarrationVoice("nb-NO-FinnNeural")).toBe(true);
    expect(isNarrationVoice("my-own-voice")).toBe(false);
  });

  it("cuts the words into pieces at lines, then sentences, then words, none longer than asked, nothing lost", () => {
    const script = ["Kort linje.", "En setning. En til! Og en tredje?", "x".repeat(25)].join("\n");
    const pieces = narrationPieces(script, 20);
    for (const piece of pieces) expect(piece.length).toBeLessThanOrEqual(20);
    expect(pieces.join(" ").replace(/\s+/g, "")).toBe(script.replace(/\s+/g, ""));
    expect(narrationPieces("En.\nTo.", 100)).toEqual(["En.\nTo."]);
    expect(narrationPieces("", 100)).toEqual([]);
  });

  it("asks for each piece in SSML, the words escaped, a pause between lines, at the pace asked", () => {
    const ssml = narrationSsml("A & B <c>\n\"d\" 'e'", "nb-NO-FinnNeural", -10);
    expect(ssml).toBe(
      '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="nb-NO"><voice name="nb-NO-FinnNeural"><prosody rate="-10%">' +
        'A &amp; B &lt;c&gt;<break time="500ms"/>&quot;d&quot; &apos;e&apos;</prosody></voice></speak>',
    );
    expect(narrationSsml("Hei", "sv-SE-SofieNeural", 0)).toContain('rate="+0%"');
    expect(() => narrationSsml("Hei", "en-US-Somebody", 0)).toThrow();
  });

  it("tells a file's length from its size, and writes it as minutes and seconds", () => {
    expect(narrationSeconds(12_000 * 95)).toBe(95);
    expect(narrationSeconds(10)).toBe(1);
    expect(clockOf(95)).toBe("1:35");
    expect(clockOf(5)).toBe("0:05");
  });
});
