"use client";

import { Download } from "lucide-react";

import { downloadText } from "@/lib/download-text";

import { Button } from "./ui/button";

/**
 * The style guide's downloads (D976): the theme's tokens, one press for Homer; the site's CSS variables one step away, under *Other formats*,
 * for Lisa. Both are written on the server from the theme's settings and only saved here.
 */
export function StyleGuideDownload({
  tokens,
  css,
  files,
  words,
}: {
  tokens: string;
  css: string;
  files: { tokens: string; css: string };
  words: { download: string; downloadHint: string; more: string; css: string; cssHint: string };
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button kind="main" icon={<Download aria-hidden />} onClick={() => downloadText(tokens, files.tokens, "application/json")}>
          {words.download}
        </Button>
        <p className="text-caption text-muted">{words.downloadHint}</p>
      </div>
      <details className="group">
        <summary className="w-fit cursor-pointer text-caption text-muted underline underline-offset-2">{words.more}</summary>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button onClick={() => downloadText(css, files.css, "text/css")}>{words.css}</Button>
          <p className="text-caption text-muted">{words.cssHint}</p>
        </div>
      </details>
    </div>
  );
}
