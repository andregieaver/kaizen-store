"use client";

import { useRef, useState, type KeyboardEvent } from "react";

import { slideAt, type Slide } from "@/lib/slides";

/** The words the deck says, in the visitor's language (the lesson page's). */
export type SlideDeckWords = { slides: string; previous: string; next: string; slideOf: string; listen: string; aiVoice: string };

/**
 * A lesson's slides on the site (D1002, `docs/courses.md`), in the store's theme: one slide at a time with its title and points, the
 * previous and next buttons and the arrow keys. With the lesson read aloud (D1001) the player sits under the slides and the AI voice is said
 * under it (AI Act Art. 50); where the reading's parts match the slides (`times`), a slide turns when the voice reaches its part, and moving
 * to a slide moves the reading there. The slides' words are the lesson's own, also in its text below.
 */
export function SlideDeck({ slides, times, audio, words }: { slides: Slide[]; times: number[] | null; audio: string | null; words: SlideDeckWords }) {
  const [index, setIndex] = useState(0);
  const player = useRef<HTMLAudioElement>(null);
  const slide = slides[index] ?? slides[0];
  const go = (to: number) => {
    const next = Math.max(0, Math.min(slides.length - 1, to));
    setIndex(next);
    const el = player.current;
    if (times && el && (!el.paused || el.currentTime > 0)) el.currentTime = times[next];
  };
  // Played from the start on a later slide: the reading starts at that slide's part.
  const startAt = (el: HTMLAudioElement) => {
    if (times && index > 0 && el.currentTime < 0.5) el.currentTime = times[index];
  };
  const onKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowRight") go(index + 1);
    else if (event.key === "ArrowLeft") go(index - 1);
    else return;
    event.preventDefault();
  };
  const of = words.slideOf.replace("{n}", String(index + 1)).replace("{total}", String(slides.length));
  return (
    <section className="flex flex-col gap-3" aria-roledescription="carousel" aria-label={words.slides} data-slide-deck="">
      <div
        className="flex aspect-video w-full flex-col justify-center gap-5 overflow-hidden rounded-lg border border-border bg-surface p-6 sm:p-10 md:p-14"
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
      </div>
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
      {audio && (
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
      )}
    </section>
  );
}
