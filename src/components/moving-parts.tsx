"use client";

import type { StoryBlock, TickerBlock } from "@/lib/page-content";

import { HeadingTurns } from "./heading-turns-view";
import { StoryView } from "./story-view";
import { TickerView } from "./ticker-view";

export type MovingPartProps =
  | { kind: "ticker"; block: TickerBlock }
  | { kind: "story"; block: StoryBlock }
  | { kind: "turns"; words: string[]; seconds?: number };

/**
 * The parts moved by CSS alone (D963): a ticker band, a scroll story and a heading's words that take turns. One stand-in loads them
 * (`lazy/blocks.tsx`), because every store page's first scripts name each stand-in (`e2e/performance.spec.ts`).
 */
export function MovingPart(props: MovingPartProps) {
  if (props.kind === "ticker") return <TickerView block={props.block} />;
  if (props.kind === "story") return <StoryView block={props.block} />;
  return <HeadingTurns words={props.words} seconds={props.seconds} />;
}
