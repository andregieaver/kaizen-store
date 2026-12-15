"use client";

import { lazy } from "react";

/**
 * The AI manager's answer drawn as formatted text, charts and diagrams (D1012), loaded with the first answer the chat draws: a panel opened
 * on an empty conversation fetches none of it. Here, so the hand-down scan sees the words it reads (`assistantAnswer`, bloat review step 2.30).
 */
export const AnswerText = lazy(() => import("../answer-text"));
/** The same answer as plain sentences, for the live region a screen reader follows. */
export const PlainAnswer = lazy(() => import("../answer-text").then((m) => ({ default: m.PlainAnswer })));
