"use client";

import type { CSSProperties } from "react";

import type { StoryBlock, StoryStep } from "@/lib/page-content";
import { STORY_CSS } from "@/lib/story";

type Picture = NonNullable<StoryStep["picture"]>;

/**
 * The picture each step shows on the stage (D963): its own, else the one before it, else the first there is; none for a story without one.
 * The stage holds one for every step, so its pictures and the steps pair by place.
 */
export function stagePictures(steps: StoryStep[]): (Picture | null)[] {
  const first = steps.find((step) => step.picture)?.picture ?? null;
  let last: Picture | null = first;
  return steps.map((step) => (last = step.picture ?? last));
}

/**
 * A scroll story (D963) on the site and in the builder's canvas: moved by CSS scroll timelines alone (`STORY_CSS`, drawn with the story),
 * drawn by the server as other page parts are (`lazy/blocks.tsx`), its script loaded only on a page that has one. Each step holds its own picture, shown above its words where the stage is not drawn; the stage shows them beside
 * the steps otherwise. Only one of the two is drawn at a time, so a screen reader meets each picture once.
 */
export function StoryView({ block }: { block: StoryBlock }) {
  const steps = block.steps.filter((step) => step.title.trim() || step.text.trim() || step.picture);
  if (steps.length === 0) return null;
  const stage = stagePictures(steps);
  const ratio = stage.find(Boolean);
  const picture = (p: Picture, alt: string, key?: number) => (
    // eslint-disable-next-line @next/next/no-img-element -- the store's own picture, drawn at the stage's size
    <img key={key} src={p.url} alt={alt} width={p.width} height={p.height} loading="lazy" decoding="async" className="kz-st-pic" />
  );
  return (
    <div data-story="" data-side={block.side} style={ratio ? ({ "--kz-st-ratio": `${ratio.width}/${ratio.height}` } as CSSProperties) : undefined}>
      <style href="kz-story" precedence="parts">
        {STORY_CSS}
      </style>
      <div className="kz-st-grid">
        <ol className="kz-st-steps">
          {steps.map((step) => (
            <li key={step.id} className="kz-st-step">
              {step.picture && picture(step.picture, step.picture.alt)}
              {step.title.trim() && (
                <p data-kz-text="title" className="text-2xl leading-snug font-semibold text-balance">
                  {step.title}
                </p>
              )}
              {step.text.trim() && (
                <p data-kz-text="body" className="whitespace-pre-line text-muted [overflow-wrap:anywhere]">
                  {step.text}
                </p>
              )}
            </li>
          ))}
        </ol>
        {ratio && (
          <div className="kz-st-stage">
            {/* A step without a picture keeps the one before it, described once. */}
            <div className="kz-st-frame">{stage.map((p, i) => p && picture(p, steps[i].picture ? p.alt : "", i))}</div>
          </div>
        )}
      </div>
    </div>
  );
}
