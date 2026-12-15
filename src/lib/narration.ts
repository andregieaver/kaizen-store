/**
 * Lessons read aloud (D1001, `docs/courses.md` C3b.1): the voices on offer, the words a lesson is read from, the pieces it is sent in and the
 * SSML each piece is asked for in. The voices are Azure AI Speech's stock neural voices, in the EU (`src/server/speech.ts`); no voice is
 * anyone's own. Pure: no I/O.
 */

import { richTextPlain, type RichTextDoc } from "./rich-text-doc";

/** A stock voice: Azure's name for it, its language (BCP 47) and what the owner reads in the list. */
export type NarrationVoice = { id: string; lang: string; name: string; gender: "female" | "male" };

const voice = (id: string, gender: NarrationVoice["gender"]): NarrationVoice => {
  const [language, region, rest] = id.split("-");
  return { id, lang: `${language}-${region}`, name: rest.replace(/Neural$/, ""), gender };
};

/** Every voice on offer, the default for its language first. */
export const NARRATION_VOICES: readonly NarrationVoice[] = [
  voice("nb-NO-PernilleNeural", "female"),
  voice("nb-NO-FinnNeural", "male"),
  voice("nb-NO-IselinNeural", "female"),
  voice("sv-SE-SofieNeural", "female"),
  voice("sv-SE-MattiasNeural", "male"),
  voice("sv-SE-HilleviNeural", "female"),
  voice("da-DK-ChristelNeural", "female"),
  voice("da-DK-JeppeNeural", "male"),
  voice("fi-FI-SelmaNeural", "female"),
  voice("fi-FI-HarriNeural", "male"),
  voice("is-IS-GudrunNeural", "female"),
  voice("is-IS-GunnarNeural", "male"),
  voice("en-GB-SoniaNeural", "female"),
  voice("en-GB-RyanNeural", "male"),
  voice("en-US-JennyNeural", "female"),
  voice("en-US-GuyNeural", "male"),
  voice("de-DE-KatjaNeural", "female"),
  voice("de-DE-ConradNeural", "male"),
  voice("nl-NL-ColetteNeural", "female"),
  voice("nl-NL-MaartenNeural", "male"),
  voice("fr-FR-DeniseNeural", "female"),
  voice("fr-FR-HenriNeural", "male"),
  voice("es-ES-ElviraNeural", "female"),
  voice("es-ES-AlvaroNeural", "male"),
  voice("it-IT-ElsaNeural", "female"),
  voice("it-IT-DiegoNeural", "male"),
  voice("pl-PL-ZofiaNeural", "female"),
  voice("pl-PL-MarekNeural", "male"),
  voice("pt-PT-RaquelNeural", "female"),
  voice("pt-PT-DuarteNeural", "male"),
];

const VOICE_IDS = new Set(NARRATION_VOICES.map((v) => v.id));
export const isNarrationVoice = (id: string): boolean => VOICE_IDS.has(id);
export const narrationVoice = (id: string): NarrationVoice | null => NARRATION_VOICES.find((v) => v.id === id) ?? null;

/** Languages written with another code than their voices' (Norwegian Nynorsk and plain `no` are read by the Bokmål voices). */
const SAME_VOICES: Record<string, string> = { no: "nb", nn: "nb" };

/** The voice a store's language is read in: its language's first voice, else English. */
export function defaultNarrationVoice(locale: string | null | undefined): NarrationVoice {
  const language = (locale ?? "").toLowerCase().split(/[-_]/)[0];
  const wanted = SAME_VOICES[language] ?? language;
  return NARRATION_VOICES.find((v) => v.lang.toLowerCase().startsWith(`${wanted}-`)) ?? NARRATION_VOICES.find((v) => v.id === "en-GB-SoniaNeural")!;
}

/** How fast the voice reads, in percent slower or faster than its own pace. */
export const NARRATION_RATES = [-20, -10, 0, 10, 20] as const;
export type NarrationRate = (typeof NARRATION_RATES)[number];
export const isNarrationRate = (n: number): n is NarrationRate => (NARRATION_RATES as readonly number[]).includes(n);

/** The longest lesson read aloud, in characters of its words (about half an hour of speech). */
export const NARRATION_TEXT_MAX = 30_000;
/** The characters a store's lessons may be read in a calendar month (about 7 courses of 6,000 words; Azure's list price is $15 a million). */
export const NARRATION_CHARACTERS_A_MONTH = 250_000;
/** The longest piece sent in one request: Azure reads at most ten minutes of audio per request, about 9,000 characters. */
export const NARRATION_PIECE_MAX = 3_000;
/** What Azure is asked for: MP3, 24 kHz, 96 kbit/s, mono, so a file's length is its size over 12,000 bytes a second. */
export const NARRATION_FORMAT = "audio-24khz-96kbitrate-mono-mp3";
export const NARRATION_BYTES_A_SECOND = 96_000 / 8;

/** The lines a lesson is read from: its title, then each block of its text (a heading, a paragraph, a list's item) as one line. */
export function narrationScript(title: string, body: RichTextDoc): string {
  const lines = [title.trim(), ...richTextPlain(body).split("\n")].map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  return lines.join("\n");
}

/** The script cut into pieces of at most `max` characters, at a line, else at a sentence, else at a space, else anywhere. */
export function narrationPieces(script: string, max = NARRATION_PIECE_MAX): string[] {
  const pieces: string[] = [];
  let current = "";
  const push = () => {
    if (current.trim()) pieces.push(current.trim());
    current = "";
  };
  const add = (part: string, joiner: string) => {
    if (current && current.length + joiner.length + part.length > max) push();
    current = current ? `${current}${joiner}${part}` : part;
  };
  for (const line of script.split("\n")) {
    if (line.length <= max) {
      add(line, "\n");
      continue;
    }
    for (const sentence of line.split(/(?<=[.!?…])\s+/)) {
      if (sentence.length <= max) {
        add(sentence, " ");
        continue;
      }
      for (const word of sentence.split(" ")) {
        for (let at = 0; at < word.length; at += max) add(word.slice(at, at + max), " ");
      }
    }
  }
  push();
  return pieces;
}

const escapeXml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** One piece as SSML for its voice and pace: each line its own sentence group, with a short pause between lines. */
export function narrationSsml(piece: string, voiceId: string, rate: NarrationRate): string {
  const v = narrationVoice(voiceId);
  if (!v) throw new Error("Not a narration voice.");
  const lines = piece.split("\n").map(escapeXml).join('<break time="500ms"/>');
  const pace = `${rate >= 0 ? "+" : ""}${rate}%`;
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${v.lang}"><voice name="${v.id}"><prosody rate="${pace}">${lines}</prosody></voice></speak>`;
}

/** A file's length in whole seconds, from its size (`NARRATION_FORMAT` is a constant bit rate). */
export const narrationSeconds = (bytes: number): number => Math.max(1, Math.round(bytes / NARRATION_BYTES_A_SECOND));

/** Minutes and seconds, `m:ss`. */
export const clockOf = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
