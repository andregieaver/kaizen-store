"use client";

import type { SpinBlock, SpotsBlock, StoryBlock, TickerBlock } from "@/lib/page-content";
import type { SpotCard } from "@/lib/spots";

import { HeadingTurns } from "./heading-turns-view";
import { SpinView } from "./spin-view";
import { SpotsView } from "./spots-view";
import { StoryView } from "./story-view";
import { TickerView } from "./ticker-view";

export type MovingPartProps =
  | { kind: "ticker"; block: TickerBlock }
  | { kind: "story"; block: StoryBlock }
  | { kind: "turns"; words: string[]; seconds?: number }
  | { kind: "spin"; block: SpinBlock }
  | { kind: "spots"; block: SpotsBlock; cards?: Record<string, SpotCard> };

/**
 * The parts that move or open in the visitor's hands with their own CSS (D963, D964): a ticker band, a scroll story, a heading's words
 * that take turns, spin the product and a shoppable picture. One stand-in loads them (`lazy/blocks.tsx`), because every store page's first
 * scripts name each stand-in (`e2e/performance.spec.ts`).
 */
export function MovingPart(props: MovingPartProps) {
  switch (props.kind) {
    case "ticker":
      return <TickerView block={props.block} />;
    case "story":
      return <StoryView block={props.block} />;
    case "spin":
      return <SpinView block={props.block} />;
    case "spots":
      return <SpotsView block={props.block} cards={props.cards} />;
    case "turns":
      return <HeadingTurns words={props.words} seconds={props.seconds} />;
  }
}
