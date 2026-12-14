"use client";

import { useEffect, useState } from "react";

/**
 * What the browser draws for one specimen of the style guide (D976): its size, line height, weight, letter spacing and font, read from
 * the element itself, so the theme's elements, the site's own CSS and the screen size are all in it. Read once the fonts have come and
 * again when the window's width changes.
 */
export function MeasuredSpec({ target, device }: { target: string; device: string }) {
  const [spec, setSpec] = useState<{ metrics: string; family: string } | null>(null);
  useEffect(() => {
    const read = () => {
      const element = document.querySelector<HTMLElement>(target);
      setSpec(element ? describeText(getComputedStyle(element), device) : null);
    };
    const frame = requestAnimationFrame(read);
    void document.fonts?.ready.then(read);
    window.addEventListener("resize", read);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", read);
    };
  }, [target, device]);
  return spec ? (
    <>
      <span className="block tabular-nums">{spec.metrics}</span>
      <span className="block">{spec.family}</span>
    </>
  ) : null;
}

const round = (value: number) => Math.round(value * 100) / 100;

/** `48px / 1.1 · 700` and `Inter`: the size, the line height as a multiple of it, the weight and a letter spacing other than none; the font. */
export function describeText(style: Pick<CSSStyleDeclaration, "fontSize" | "lineHeight" | "fontWeight" | "letterSpacing" | "fontFamily">, device: string): { metrics: string; family: string } {
  const size = parseFloat(style.fontSize);
  const line = style.lineHeight === "normal" ? "normal" : String(round(parseFloat(style.lineHeight) / size));
  const spacing = style.letterSpacing === "normal" || parseFloat(style.letterSpacing) === 0 ? "" : ` · ${style.letterSpacing}`;
  const first = style.fontFamily.split(",")[0]?.trim().replace(/^["']|["']$/g, "") ?? "";
  const family = /^(ui-|system-ui|-apple-system|BlinkMacSystemFont|sans-serif|serif|monospace)/.test(first) || !first ? device : first;
  return { metrics: `${round(size)}px / ${line} · ${style.fontWeight}${spacing}`, family };
}
