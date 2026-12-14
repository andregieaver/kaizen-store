"use client";

import { createContext } from "react";

/**
 * Whether the builder is in words and pictures only (D986, a page whose layout is locked): a part's settings show what it says (its
 * Content tab) and nothing of its look, motion or who sees it.
 */
export const WordsOnly = createContext(false);
