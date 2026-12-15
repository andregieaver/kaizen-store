"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { cueAt, type Cue } from "@/lib/presenter";
import { slideAt, type Slide } from "@/lib/slides";

/** The words the deck says, in the visitor's language (the lesson page's). */
export type SlideDeckWords = { slides: string; previous: string; next: string; slideOf: string; listen: string; aiVoice: string };
/** The presenter's player's words (D1004). */
export type PresenterWords = { presenter: string; aiPresenter: string; play: string; pause: string; captions: string; seek: string };
/** A lesson's presenter video: a signed address, its captions and where the presenter stands on the slides. */
export type DeckPresenter = { url: string; cues: Cue[] | null; place: "corner" | "beside" };

/** Minutes and seconds, `m:ss`. */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/**
 * The presenter's own buttons (D1004): play and pause, where in the lesson, how long, and the captions switched on and off. The video has
 * no browser controls of its own, so it can sit in a circle on the slide; its captions are drawn by the deck from the stored cues.
 */
function PresenterBar({
  playing,
  time,
  length,
  captions,
  onToggle,
  onSeek,
  onCaptions,
  hasCues,
  words,
}: {
  playing: boolean;
  time: number;
  length: number;
  captions: boolean;
  onToggle: () => void;
  onSeek: (at: number) => void;
  onCaptions: (on: boolean) => void;
  hasCues: boolean;
  words: PresenterWords;
}) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <button type="button" onClick={onToggle} className="button-primary inline-flex min-h-11 min-w-11 items-center justify-center rounded-button px-4" aria-label={playing ? words.pause : words.play}>
        <span aria-hidden>{playing ? "❚❚" : "▶"}</span>
      </button>
      <input
        type="range"
        min={0}
        max={Math.max(1, Math.round(length))}
        step={1}
        value={Math.round(time)}
        onChange={(event) => onSeek(Number(event.currentTarget.value))}
        aria-label={words.seek}
        aria-valuetext={`${clock(time)} / ${clock(length)}`}
        className="min-h-11 min-w-0 flex-1 accent-current"
      />
      <span className="tabular-nums text-muted">
        {clock(time)} / {clock(length)}
      </span>
      {hasCues && (
        <button type="button" onClick={() => onCaptions(!captions)} aria-pressed={captions} className={`min-h-11 rounded-button border px-3 ${captions ? "border-current" : "border-border text-muted"}`}>
          <abbr title={words.captions} className="no-underline">
            CC
          </abbr>
        </button>
      )}
    </div>
  );
}

/** The presenter's state: playing or not, where, how long, captions on; and the video's handlers that keep it. */
function usePresenter(onTime?: (at: number) => void, onPlay?: (el: HTMLVideoElement) => void) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [captions, setCaptions] = useState(true);
  const handlers = {
    onPlay: (event: { currentTarget: HTMLVideoElement }) => {
      setPlaying(true);
      onPlay?.(event.currentTarget);
    },
    onPause: () => setPlaying(false),
    onEnded: () => setPlaying(false),
    onLoadedMetadata: (event: { currentTarget: HTMLVideoElement }) => setLength(event.currentTarget.duration || 0),
    onTimeUpdate: (event: { currentTarget: HTMLVideoElement }) => {
      setTime(event.currentTarget.currentTime);
      onTime?.(event.currentTarget.currentTime);
    },
  };
  const toggle = () => {
    const el = video.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => undefined);
    else el.pause();
  };
  const seek = (at: number) => {
    if (video.current) video.current.currentTime = at;
  };
  return { video, playing, time, length, captions, setCaptions, handlers, toggle, seek };
}

/** The caption line under the slide (or the presenter), kept two lines high so the page does not jump. */
function CaptionLine({ text }: { text: string | null }) {
  return (
    <p className="min-h-[3.25em] rounded-md bg-surface px-3 py-2 text-center text-base leading-snug" data-captions="">
      {text}
    </p>
  );
}

/**
 * A lesson's slides on the site (D1002, `docs/courses.md`), in the store's theme: one slide at a time with its title and points, the
 * previous and next buttons and the arrow keys. With the lesson read aloud (D1001) the player sits under the slides and the AI voice is said
 * under it (AI Act Art. 50); with a presenter (D1004) the presenter's video stands in a circle on the slide or beside it, with its own
 * buttons and captions, and the line says an AI avatar and voice present it. Where the parts match the slides (`times`), a slide turns
 * when the voice reaches its part, and moving to a slide moves the voice there. The slides' words are the lesson's own, also in its text.
 */
export function SlideDeck({
  slides,
  times,
  audio,
  presenter = null,
  words,
  presenterWords,
}: {
  slides: Slide[];
  times: number[] | null;
  audio: string | null;
  presenter?: DeckPresenter | null;
  words: SlideDeckWords;
  presenterWords?: PresenterWords;
}) {
  const [index, setIndex] = useState(0);
  const player = useRef<HTMLAudioElement>(null);
  const slide = slides[index] ?? slides[0];
  // Played from the start on a later slide: the voice starts at that slide's part.
  const startAt = (el: HTMLMediaElement) => {
    if (times && index > 0 && el.currentTime < 0.5) el.currentTime = times[index];
  };
  const { video: presenterVideo, playing, time, length, captions, setCaptions, handlers, toggle, seek } = usePresenter(
    times ? (at) => setIndex(slideAt(times, at)) : undefined,
    times ? startAt : undefined,
  );
  const media = (): HTMLMediaElement | null => (presenter ? presenterVideo.current : player.current);
  const go = (to: number) => {
    const next = Math.max(0, Math.min(slides.length - 1, to));
    setIndex(next);
    const el = media();
    if (times && el && (!el.paused || el.currentTime > 0)) el.currentTime = times[next];
  };
  const onKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowRight") go(index + 1);
    else if (event.key === "ArrowLeft") go(index - 1);
    else return;
    event.preventDefault();
  };
  const of = words.slideOf.replace("{n}", String(index + 1)).replace("{total}", String(slides.length));
  const withPresenter = presenter && presenterWords ? presenter : null;
  const corner = withPresenter?.place === "corner";
  const video = withPresenter && (
    <video
      ref={presenterVideo}
      src={withPresenter.url}
      preload="metadata"
      playsInline
      aria-label={presenterWords?.presenter}
      className={
        corner
          ? "absolute right-3 bottom-3 size-20 rounded-full border-2 border-surface object-cover shadow-lg sm:size-32 md:right-5 md:bottom-5 md:size-40"
          : "aspect-square w-full max-w-60 self-center rounded-lg object-cover md:w-60 md:self-start"
      }
      data-presenter={withPresenter.place}
      {...handlers}
    />
  );
  const cue = withPresenter?.cues && captions ? cueAt(withPresenter.cues, time) : null;
  const deck: ReactNode = (
    <div
      className={`relative flex aspect-video w-full flex-col justify-center gap-5 overflow-hidden rounded-lg border border-border bg-surface p-6 sm:p-10 md:p-14 ${corner ? "pr-28 sm:pr-44 md:pr-56" : ""}`}
      tabIndex={0}
      onKeyDown={onKey}
      aria-roledescription="slide"
      aria-label={of}
      aria-live="polite"
      data-slide={index}
    >
      <h2 className="font-heading text-2xl leading-tight tracking-tight sm:text-3xl md:text-4xl">{slide.title}</h2>
      {slide.points.length > 0 && (
        <ul className="flex list-disc flex-col gap-2 pl-6 text-base sm:text-lg md:text-xl">
          {slide.points.map((point, i) => (
            <li key={i}>{point}</li>
          ))}
        </ul>
      )}
      {corner && video}
    </div>
  );
  return (
    <section className="flex flex-col gap-3" aria-roledescription="carousel" aria-label={words.slides} data-slide-deck="">
      {withPresenter && !corner ? (
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="min-w-0 flex-1">{deck}</div>
          {video}
        </div>
      ) : (
        deck
      )}
      {withPresenter?.cues && captions && <CaptionLine text={cue?.text ?? null} />}
      {slides.length > 1 && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <button type="button" onClick={() => go(index - 1)} disabled={index === 0} className="min-h-11 rounded-button px-3 underline disabled:no-underline disabled:opacity-40">
            ← {words.previous}
          </button>
          <span className="text-muted">{of}</span>
          <button type="button" onClick={() => go(index + 1)} disabled={index === slides.length - 1} className="min-h-11 rounded-button px-3 underline disabled:no-underline disabled:opacity-40">
            {words.next} →
          </button>
        </div>
      )}
      {withPresenter && presenterWords ? (
        <figure className="flex flex-col gap-1" data-presenter-player="">
          <PresenterBar
            playing={playing}
            time={time}
            length={length}
            captions={captions}
            onToggle={toggle}
            onSeek={seek}
            onCaptions={setCaptions}
            hasCues={(withPresenter.cues?.length ?? 0) > 0}
            words={presenterWords}
          />
          <figcaption className="text-sm text-muted">{presenterWords.aiPresenter}</figcaption>
        </figure>
      ) : (
        audio && (
          <figure className="flex flex-col gap-1" data-narration="">
            <audio
              ref={player}
              controls
              preload="none"
              src={audio}
              className="w-full"
              aria-label={words.listen}
              onTimeUpdate={times ? (event) => setIndex(slideAt(times, event.currentTarget.currentTime)) : undefined}
              onPlay={times ? (event) => startAt(event.currentTarget) : undefined}
            />
            <figcaption className="text-sm text-muted">{words.aiVoice}</figcaption>
          </figure>
        )
      )}
    </section>
  );
}

/** A lesson's presenter where the course shows no slides (D1004): the video on its own, square, with its buttons, captions and AI line. */
export function LessonPresenter({ presenter, words }: { presenter: DeckPresenter; words: PresenterWords }) {
  const { video, playing, time, length, captions, setCaptions, handlers, toggle, seek } = usePresenter();
  const cue = presenter.cues && captions ? cueAt(presenter.cues, time) : null;
  return (
    <figure className="flex w-full max-w-md flex-col gap-3" data-presenter-player="">
      <video
        ref={video}
        src={presenter.url}
        preload="metadata"
        playsInline
        aria-label={words.presenter}
        className="aspect-square w-full rounded-lg object-cover"
        data-presenter="alone"
        {...handlers}
      />
      {presenter.cues && captions && <CaptionLine text={cue?.text ?? null} />}
      <PresenterBar
        playing={playing}
        time={time}
        length={length}
        captions={captions}
        onToggle={toggle}
        onSeek={seek}
        onCaptions={setCaptions}
        hasCues={(presenter.cues?.length ?? 0) > 0}
        words={words}
      />
      <figcaption className="text-sm text-muted">{words.aiPresenter}</figcaption>
    </figure>
  );
}
