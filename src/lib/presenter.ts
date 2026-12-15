/**
 * A lesson presented by a stock AI presenter (D1004, `docs/courses.md` C3b.3): the presenters on offer and their poses, how long a lesson's
 * video will be before it is made (what the month's minutes are counted in), the captions read from the video, and the second each slide
 * begins at, found by laying the lesson's parts over the captions. The presenters are Azure AI Speech's stock avatars, in the EU
 * (`src/server/avatar.ts`); none is anyone's own face. Pure: no I/O.
 */

import { PRESENTER_IDS, type PresenterId, type PresenterPlace, PRESENTER_PLACES } from "./courses-model";
import { NARRATION_VOICES, defaultNarrationVoice, type NarrationVoice } from "./narration";
import type { Cue } from "./mp4-box";

export type { Cue };

/** A stock presenter: Azure's name for it, the name the owner reads, its poses (Azure's styles, the first its own) and the voice it suits. */
export type Presenter = { id: PresenterId; name: string; poses: readonly string[]; voice: NarrationVoice["gender"] };

/** The presenters on offer (Azure's standard avatars and their styles that are neither in preview nor being retired, December 2026). */
export const PRESENTERS: readonly Presenter[] = [
  { id: "lisa", name: "Lisa", poses: ["casual-sitting"], voice: "female" },
  { id: "harry", name: "Harry", poses: ["business", "casual", "youthful"], voice: "male" },
  { id: "lori", name: "Lori", poses: ["casual", "graceful", "formal"], voice: "female" },
  { id: "max", name: "Max", poses: ["business", "casual", "formal"], voice: "male" },
  { id: "meg", name: "Meg", poses: ["formal", "casual", "business"], voice: "female" },
];

export const isPresenterId = (id: string): id is PresenterId => (PRESENTER_IDS as readonly string[]).includes(id);
export const presenterOf = (id: string): Presenter | null => PRESENTERS.find((p) => p.id === id) ?? null;
export const isPresenterPlace = (place: string): place is PresenterPlace => (PRESENTER_PLACES as readonly string[]).includes(place);

/** The presenter's pose: the one asked for where it is theirs, else their own. */
export function poseOf(presenter: Presenter, pose: string | null | undefined): string {
  return pose && presenter.poses.includes(pose) ? pose : presenter.poses[0];
}

/** The voice a presenter speaks in by default: the store's language's voice that suits them, else the language's first. */
export function presenterVoice(presenter: Presenter, locale: string | null | undefined): NarrationVoice {
  const first = defaultNarrationVoice(locale);
  return NARRATION_VOICES.find((v) => v.lang === first.lang && v.gender === presenter.voice) ?? first;
}

/** The longest lesson a presenter presents, in seconds of video (ten minutes; the bucket keeps files of up to 50 MB). */
export const PRESENTER_LESSON_SECONDS = 600;
/** The seconds of presenter video a store's lessons may be made in a calendar month: 20 minutes, the platform's cost (D1004). */
export const PRESENTER_SECONDS_A_MONTH = 1200;
/** What Azure is asked for: H.264 in MP4 (every browser plays it), 600 kbit/s, cut to the presenter's square. */
export const PRESENTER_VIDEO = {
  format: "mp4",
  codec: "h264",
  bitrateKbps: 600,
  crop: { topLeft: { x: 420, y: 0 }, bottomRight: { x: 1500, y: 1080 } },
  background: "#F5F5F4FF",
} as const;
/** Tries a lesson gets when Azure is busy or down, before it is failed. */
export const PRESENTER_TRIES = 3;
/** A video Azure has not made in this time is failed. */
export const PRESENTER_HOURS = 3;

/** About how many characters a voice says a second at its own pace: what a video's length is foreseen from. */
const CHARACTERS_A_SECOND = 15;

/**
 * How long a lesson's video will be, in whole seconds, before it is made: its characters at the voice's pace, and the half-second pause
 * between lines. What the month's minutes are held for until Azure says how long it was.
 */
export function presenterSeconds(script: string, rate: number): number {
  const lines = script.split("\n").filter((line) => line.trim().length > 0);
  const characters = lines.reduce((n, line) => n + line.length, 0);
  return Math.max(1, Math.ceil(characters / (CHARACTERS_A_SECOND * (1 + rate / 100)) + 0.5 * Math.max(0, lines.length - 1)));
}

/** Minutes for the owner to read: whole minutes, at least one. */
export const minutesOf = (seconds: number): number => Math.max(1, Math.round(seconds / 60));

/** The most captions kept for one video. */
const CUES_MAX = 3000;

/** Captions as stored (`course_presenters.cues`: `[start, end, text]` each), read back; anything else is none. */
export function readCues(value: unknown): Cue[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > CUES_MAX) return null;
  const cues: Cue[] = [];
  for (const item of value) {
    if (!Array.isArray(item) || item.length !== 3) return null;
    const [start, end, text] = item as unknown[];
    if (typeof start !== "number" || typeof end !== "number" || typeof text !== "string" || !(start >= 0 && end >= start)) return null;
    cues.push({ start, end, text: text.slice(0, 500) });
  }
  return cues;
}

/** Captions as they are stored: short, `[start, end, text]`. */
export const storedCues = (cues: readonly Cue[]): [number, number, string][] => cues.slice(0, CUES_MAX).map((c) => [c.start, c.end, c.text.slice(0, 500)]);

/** The caption shown at `at` seconds, or null between captions. */
export function cueAt(cues: readonly Cue[], at: number): Cue | null {
  let low = 0;
  let high = cues.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (cues[mid].end <= at) low = mid + 1;
    else if (cues[mid].start > at) high = mid - 1;
    else return cues[mid];
  }
  return null;
}

/** Letters and digits only, small: what a caption and a lesson's text are compared in (punctuation and spaces differ). */
const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/**
 * The second each part of the lesson begins at in its video (`parts`: `lessonPartLines()`), found where the part's first words fall in
 * the captions: the captions' words in order are the lesson's, so a part that begins a tenth of the way into a caption begins a tenth of
 * the way into its time. Null when the captions are not the lesson's words (more than a tenth longer or shorter), or there are none.
 */
export function cueMarks(parts: readonly (readonly string[])[], cues: readonly Cue[]): number[] | null {
  if (parts.length === 0 || cues.length === 0) return null;
  const lengths = parts.map((lines) => plain(lines.join(" ")).length);
  const total = lengths.reduce((a, b) => a + b, 0);
  const said = cues.map((cue) => plain(cue.text).length);
  const heard = said.reduce((a, b) => a + b, 0);
  if (total === 0 || Math.abs(heard - total) > total / 10) return null;
  const marks: number[] = [];
  let partAt = 0;
  for (let p = 0; p < parts.length; p++) {
    // Where this part begins, in the captions' letters (scaled when the two differ a little).
    const want = (partAt * heard) / total;
    let cueAt = 0;
    let mark = cues[cues.length - 1].end;
    for (let c = 0; c < cues.length; c++) {
      if (cueAt + said[c] > want || c === cues.length - 1) {
        const into = said[c] > 0 ? Math.min(1, Math.max(0, (want - cueAt) / said[c])) : 0;
        mark = cues[c].start + into * (cues[c].end - cues[c].start);
        break;
      }
      cueAt += said[c];
    }
    marks.push(p === 0 ? 0 : Math.max(marks[p - 1], Math.round(mark * 100) / 100));
    partAt += lengths[p];
  }
  return marks;
}

export { PRESENTER_IDS, PRESENTER_PLACES };
export type { PresenterId, PresenterPlace };
