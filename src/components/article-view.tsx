import Image from "next/image";

import { browserText } from "@/lib/browser-text";
import type { BlogAuthor } from "@/lib/blogs";
import { dateIn } from "@/lib/dates";
import { isSafeAddress } from "@/lib/field-parts";
import { t } from "@/lib/i18n";
import type { PageContent } from "@/lib/page-content";
import type { GridPlace } from "@/server/content-grid";

import { PageArticle } from "./page-article";

/**
 * The reading bar (D962): a thin bar in the accent colour, filled by how far the article has been scrolled through (from its top at the
 * top of the screen to its end at the bottom), by CSS alone on the article's own timeline. It runs along the foot of the site's header
 * while that shows, so a dark announcement strip cannot hide it, and at the top of the screen, under the header, once the header slides
 * away. Not drawn where the browser has no scroll timelines, nor for people who prefer less motion.
 */
const READING_CSS = `[data-kz-reading]{display:none}
@media (prefers-reduced-motion:no-preference){@supports (animation-timeline:view()){
[data-kz-article]{view-timeline:--kz-article block}
[data-kz-reading]{display:block;position:fixed;inset:0 0 auto;z-index:20;height:3px;pointer-events:none;background:var(--accent);transform-origin:0 50%;animation:kz-reading linear both;animation-timeline:--kz-article;animation-range:contain 0% contain 100%}
@supports (timeline-scope:--kz-article){
:root:has([data-kz-reading]){timeline-scope:--kz-article}
:root:has([data-kz-reading]) [data-hiding-header]::after{content:"";position:absolute;inset:auto 0 0;height:3px;pointer-events:none;background:var(--accent);transform-origin:0 50%;animation:kz-reading linear both;animation-timeline:--kz-article;animation-range:contain 0% contain 100%}
}}}
@keyframes kz-reading{from{scale:0 1}to{scale:1 1}}`;

/**
 * An article (D57): a header drawn from its settings (title, the day it was
 * first published, its author, its picture) above the rows built in the page
 * builder, so every article in the blog looks alike at the top. Kaizen's in
 * English, a store's in the market's language. Its day is the store's own (D796): one published at 23:30 in New York reads that day.
 */
export function ArticleView({
  content,
  date,
  byline,
  lang,
  locale,
  timeZone,
  place,
  inAdmin = false,
  editable = false,
  author = null,
}: {
  content: PageContent;
  /** When it was first published; a draft's preview has none yet. */
  date: string | null;
  /** Who wrote it: its author, else the store or Kaizen. */
  byline: string;
  lang: string;
  locale: string;
  /** The zone its day is read in: the store's (`store.timeZone`), or `PLATFORM_TIME_ZONE` on Kaizena Flow's own pages (D796). */
  timeZone: string;
  place: GridPlace;
  /** Shown in the admin (a preview), where its own CSS stays inside it (D100). */
  inAdmin?: boolean;
  /** Signed-in staff may change its headings' and texts' words where they stand (D192): `PageArticle`'s. */
  editable?: boolean;
  /** Its author record (D341), drawn after the article with their picture, short text and link; none, the byline only. */
  author?: BlogAuthor | null;
}) {
  const m = t(lang);
  // The reading bar (D962): on the site, unless the article turns it off; never in the admin's preview, which scrolls in a frame of its own.
  const reading = !inAdmin && content.readingBar !== false;
  return (
    <article className="flex flex-col gap-8" data-kz-article={reading ? "" : undefined}>
      {reading && (
        <>
          <style href="kz-reading" precedence="parts">
            {READING_CSS}
          </style>
          <div aria-hidden data-kz-reading="" />
        </>
      )}
      <header className="mx-auto flex w-full max-w-(--content-width) flex-col gap-4 px-4">
        <h1 className="text-3xl font-heading tracking-tight text-balance kzb-md-text-4xl">{content.title}</h1>
        <p className="text-sm text-muted">
          {date && (
            <>
              <time dateTime={date}>{dateIn(timeZone, date, "long", locale)}</time>
              {" · "}
            </>
          )}
          {m.byAuthor(byline)}
        </p>
        {/* `kzg`: where the picture of the card that opened the post moves to (D973, `pageMoveCss()`). */}
        {content.thumbnail && (
          <Image
            src={content.thumbnail.url}
            alt={content.thumbnail.alt}
            width={content.thumbnail.width}
            height={content.thumbnail.height}
            unoptimized
            priority
            className="kzg h-auto w-full rounded-lg bg-surface"
          />
        )}
      </header>
      <PageArticle content={content} place={place} titled inAdmin={inAdmin} editable={editable} />
      {author && <AuthorBox author={author} lang={lang} />}
    </article>
  );
}

/** An article's author (D341): their picture, name, short text and link (drawn only when it is a safe address). Their words are text. */
function AuthorBox({ author, lang }: { author: BlogAuthor; lang: string }) {
  const m = browserText(lang).blogComments;
  const link = author.link && isSafeAddress(author.link) ? author.link.trim() : null;
  return (
    <aside aria-label={m.aboutAuthor} data-blog-author="" className="mx-auto flex w-full max-w-(--content-width) gap-4 px-4">
      {author.picture && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={author.picture} alt="" width={72} height={72} loading="lazy" className="size-18 shrink-0 rounded-full bg-surface object-cover" />
      )}
      <div className="flex flex-col gap-1">
        <p className="text-sm text-muted">{m.aboutAuthor}</p>
        <p className="text-lg font-heading">{author.name}</p>
        {author.bio && <p className="whitespace-pre-line">{author.bio}</p>}
        {link && (
          <a href={link} className="w-fit underline" rel={link.startsWith("/") || link.startsWith("#") ? undefined : "noopener"}>
            {m.authorLink}
          </a>
        )}
      </div>
    </aside>
  );
}
