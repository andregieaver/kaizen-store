/**
 * The product editor's words (D1079): PRODUCT_WORDS without what only the server reads (`actions`, `page`) and without a bundle's own
 * (PRODUCT_BUNDLE_WORDS), the same objects in both languages. Server code reads it as PRODUCT_EDITOR_WORDS[lang].
 * Never import this from a "use client" file: it holds both languages.
 */
import { without } from "../admin-area";
import { PRODUCT_WORDS } from "./product";

export const PRODUCT_EDITOR_WORDS = without(PRODUCT_WORDS, ["actions", "page", "bundle"]);
