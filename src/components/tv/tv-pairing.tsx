import { showTvCode, type TvLang } from "@/lib/tv-board";
import { fillTv, type TvWords } from "@/lib/tv-words";

/**
 * What a TV shows until it is connected (D1014): the code to type in the admin, big enough to read across a room, the two steps, and when a
 * new code comes. Drawn on the same stage and in the Ink look, so the board takes over where it stood.
 */
export function TvPairing({ code, expiresAt, now, words: w, notice }: { code: string | null; expiresAt: string | null; now: number; lang: TvLang; words: TvWords; notice?: string | null }) {
  const minutes = expiresAt ? Math.max(1, Math.ceil((Date.parse(expiresAt) - now) / 60_000)) : null;
  return (
    <div className="tv-stage tv-ink tv-pair" data-tv-stage="">
      <h1>{w.pairTitle}</h1>
      <ol>
        <li>1. {w.pairStep1}</li>
        <li>2. {w.pairStep2}</li>
      </ol>
      <div className="tv-code tv-num" aria-live="polite" key={code ?? "none"}>
        {code ? showTvCode(code) : "··· ···"}
      </div>
      {minutes !== null ? <div className="tv-small">{fillTv(w.pairExpires, { minutes })}</div> : null}
      <div className="tv-pair-foot">{w.pairPrivacy}</div>
      {notice ? <div className="tv-banner">{notice}</div> : null}
    </div>
  );
}
