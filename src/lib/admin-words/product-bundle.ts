/**
 * The productBundle cut (D1079): the group bundle of PRODUCT_WORDS, the same object in both languages, handed where a product is a bundle or
 * may become one: a saved product never changes to or from it. Server code reads it as PRODUCT_BUNDLE_WORDS[lang].
 * Never import this from a "use client" file: it holds both languages.
 */
import { cut } from "../admin-area";
import { PRODUCT_WORDS } from "./product";

export const PRODUCT_BUNDLE_WORDS = cut(PRODUCT_WORDS, ["bundle"]);
