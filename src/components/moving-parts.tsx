"use client";

import type { AnimationVector, VectorPlay } from "@/lib/animation-model";
import type { SpinBlock, SpotsBlock, StoryBlock, TickerBlock } from "@/lib/page-content";
import type { SpotCard } from "@/lib/spots";

import { HeadingTurns } from "./heading-turns-view";
import { SpinView } from "./spin-view";
import { SpotsView } from "./spots-view";
import { StoryView } from "./story-view";
import { TickerView } from "./ticker-view";
import { VectorAnimation } from "./vector-animation-view";

export type MovingPartProps =
  | { kind: "ticker"; block: TickerBlock }
  | { kind: "story"; block: StoryBlock }
  | { kind: "turns"; words: string[]; seconds?: number }
  | { kind: "spin"; block: SpinBlock }
  | { kind: "spots"; block: SpotsBlock; cards?: Record<string, SpotCard> }
  | { kind: "vector"; vector: AnimationVector; alt: string; width: number; height: number; play?: VectorPlay; loop?: boolean };

/**
 * The parts that move or open in the visitor's hands with their own CSS (D963, D964): a ticker band, a scroll story, a heading's words
 * that take turns, spin the product, a shoppable picture, and a Lottie, Rive or Spline animation (D972, its players loaded when it is near). One stand-in loads them (`lazy/blocks.tsx`), because every store page's first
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
    case "vector":
      return <VectorAnimation vector={props.vector} alt={props.alt} width={props.width} height={props.height} play={props.play} loop={props.loop} />;
  }
}
