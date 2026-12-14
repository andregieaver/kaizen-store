"use client";

import { createContext } from "react";

import type { RowGate } from "@/lib/content-lock";

/**
 * The lock of the gate row a canvas part is drawn in (D974, D979), or null: the email box's stand-in signs members in where the lock is
 * theirs. Its own small module, so the builder's first scripts carry the context and not the stand-in.
 */
export const CanvasGate = createContext<RowGate | null>(null);
