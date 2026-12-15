import type { ReactNode } from "react";

import { RefreshWhile } from "@/components/admin/refresh-while";
import { fillWords } from "@/lib/admin-fill";
import type { AdminLang } from "@/lib/admin-lang";
import type { Membership } from "@/server/auth";

/**
 * What the lesson and course cards of the studio's makers share (read aloud, D1001; presented, D1004): a lesson's waiting, failed and
 * out-of-date lines, and a course's heading with how many of its lessons are made, waiting, out of date or failed.
 */

/** What a lesson's card is given besides its words and its file's state: the maker set up, the lesson's text, this month's room, the actions. */
export type LessonMakingProps<A> = {
  member: Membership;
  lang: AdminLang;
  hasText: boolean;
  on: boolean;
  /** What is left this month: characters to read aloud, seconds of presenter video. */
  left: number;
  act: (op: string) => A;
  ids: Record<string, string>;
};

type Counts = { lessons: number; made: number; waiting: number; stale: number; failed: number };
type CourseWords = { course: string; courseIntro: string; courseState: string; courseWaiting: string; courseStale: string; courseFailed: string };

/**
 * A lesson's file being made (the page refreshes until it is), why it failed, or that the lesson changed after it was made; then why it
 * cannot be made (`blocked`), or the button and its line (`children`) while nothing is being made.
 */
export function LessonMakingState({
  busy,
  waiting,
  failed,
  stale,
  refresh,
  blocked,
  children,
}: {
  busy: boolean;
  waiting: string;
  /** Why the last try failed, or null. */
  failed: string | null;
  /** That the lesson changed after its file was made, or null. */
  stale: string | null;
  /** Seconds between refreshes while it is being made. */
  refresh: number;
  /** Why it cannot be made now (not set up, no text, too long), or null. */
  blocked: string | null;
  children: ReactNode;
}) {
  return (
    <>
      {busy && (
        <>
          <p className="text-body text-ink-2" role="status">
            {waiting}
          </p>
          <RefreshWhile seconds={refresh} />
        </>
      )}
      {failed && <p className="text-body text-danger">{failed}</p>}
      {stale && !busy && <p className="text-body text-ink-2">{stale}</p>}
      {blocked ? <p className="text-body text-muted">{blocked}</p> : !busy && children}
    </>
  );
}

/** A course card's heading, and how many of its lessons are made, waiting, out of date or failed (refreshing while any wait). */
export function CourseMakingHead({ counts, w, refresh }: { counts: Counts; w: CourseWords; refresh: number }) {
  const facts = [
    fillWords(w.courseState, { made: counts.made, lessons: counts.lessons }),
    counts.waiting > 0 ? fillWords(w.courseWaiting, { n: counts.waiting }) : null,
    counts.stale > 0 ? fillWords(w.courseStale, { n: counts.stale }) : null,
    counts.failed > 0 ? fillWords(w.courseFailed, { n: counts.failed }) : null,
  ].filter(Boolean);
  return (
    <>
      <h2 className="text-title">{w.course}</h2>
      <p className="text-sm text-muted">{w.courseIntro}</p>
      {counts.made + counts.waiting + counts.stale + counts.failed > 0 && <p className="text-body text-ink-2">{facts.join(" ")}</p>}
      {counts.waiting > 0 && <RefreshWhile seconds={refresh} />}
    </>
  );
}
