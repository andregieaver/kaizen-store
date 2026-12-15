import { NarrationForm, ButtonForm, type VoiceChoice } from "@/components/admin/courses/course-forms";
import { RefreshWhile } from "@/components/admin/refresh-while";
import { Card } from "@/components/admin/ui";
import { adminDate } from "@/lib/admin-date";
import { fillWords } from "@/lib/admin-fill";
import { ADMIN_LANG_FACTS, type AdminLang } from "@/lib/admin-lang";
import type { CoursesMessages } from "@/lib/admin-messages/courses.en";
import { clockOf, defaultNarrationVoice, NARRATION_RATES, NARRATION_VOICES, narrationVoice, type NarrationRate } from "@/lib/narration";
import type { Membership } from "@/server/auth";
import type { CourseNarration, LessonNarration } from "@/server/course-narration";

/**
 * The read-aloud cards (D1001, `docs/courses.md` C3b.1): a lesson's (play what was made, read it again when the lesson changed) and a
 * course's (how many of its lessons are read aloud, and one button for the rest). Server parts: the form is the client's.
 */

type Action = Parameters<typeof NarrationForm>[0]["action"];
type W = CoursesMessages["narration"];

const RATE_WORDS: Record<NarrationRate, keyof W["rates"]> = { [-20]: "slower", [-10]: "slow", 0: "normal", 10: "fast", 20: "faster" };

/** Every voice, the store's language's first, each named with its language and whether a woman or a man reads. */
export function voiceChoices(lang: AdminLang, storeLocale: string | null, w: W): VoiceChoice[] {
  const names = new Intl.DisplayNames([ADMIN_LANG_FACTS[lang].locale], { type: "language" });
  const own = defaultNarrationVoice(storeLocale).lang;
  return [...NARRATION_VOICES]
    .sort((a, b) => Number(b.lang === own) - Number(a.lang === own))
    .map((v) => ({ id: v.id, label: `${v.name} · ${names.of(v.lang) ?? v.lang} · ${w[v.gender]}` }));
}

const rateChoices = (w: W) => NARRATION_RATES.map((value) => ({ value, label: w.rates[RATE_WORDS[value]] }));

const voiceName = (id: string | null) => (id ? (narrationVoice(id)?.name ?? id) : "");

/** A lesson's card on its admin page. */
export function LessonNarrationCard({
  member,
  lang,
  w,
  narration,
  hasText,
  on,
  left,
  act,
  ids,
}: {
  member: Membership;
  lang: AdminLang;
  w: W;
  narration: LessonNarration;
  hasText: boolean;
  on: boolean;
  left: number;
  act: (op: string) => Action;
  ids: Record<string, string>;
}) {
  const busy = narration.state === "waiting" || narration.state === "making";
  const storeLocale = member.store.localization.locales[0] ?? null;
  const form = (submit: string, primary: boolean) => (
    <NarrationForm
      action={act("lesson.narrate")}
      ids={ids}
      submit={submit}
      primary={primary}
      voices={voiceChoices(lang, storeLocale, w)}
      voice={narration.voice}
      rate={narration.rate}
      rates={rateChoices(w)}
      words={w}
    />
  );
  return (
    <Card>
      <div className="flex flex-col gap-4 p-5" data-narration={narration.state ?? "none"}>
        <div className="flex flex-col gap-1">
          <h2 className="text-title">{w.title}</h2>
          <p className="text-sm text-muted">{w.intro}</p>
        </div>
        {narration.url && (
          <div className="flex flex-col gap-2">
            <audio controls preload="none" src={narration.url} className="w-full max-w-xl" aria-label={w.title} />
            <p className="text-sm text-ink-2">
              {fillWords(w.made, {
                voice: voiceName(narration.madeVoice),
                length: clockOf(narration.seconds ?? 0),
                date: narration.madeAt ? adminDate(member.store, narration.madeAt, "day", lang) : "",
              })}
            </p>
          </div>
        )}
        {busy && (
          <>
            <p className="text-body text-ink-2" role="status">
              {w.waiting}
            </p>
            <RefreshWhile seconds={5} />
          </>
        )}
        {narration.state === "failed" && narration.problem && <p className="text-body text-danger">{w.failed[narration.problem]}</p>}
        {narration.stale && !busy && <p className="text-body text-ink-2">{w.stale}</p>}
        {!on ? (
          <p className="text-body text-muted">{w.off}</p>
        ) : !hasText ? (
          <p className="text-body text-muted">{w.noText}</p>
        ) : (
          !busy && (
            <>
              {form(narration.state === null ? w.make : w.again, narration.state === null || narration.stale || narration.state === "failed")}
              <p className="text-xs text-muted">{fillWords(w.left, { n: left.toLocaleString(ADMIN_LANG_FACTS[lang].locale) })}</p>
            </>
          )
        )}
        {narration.url && !busy && (
          <div>
            <ButtonForm action={act("lesson.narration.remove")} ids={ids} label={w.remove} />
          </div>
        )}
      </div>
    </Card>
  );
}

/** A course's card: its lessons read aloud, and one button for those that are not (or the whole course in another voice). */
export function CourseNarrationCard({
  lang,
  storeLocale,
  w,
  narration,
  on,
  act,
  ids,
}: {
  lang: AdminLang;
  storeLocale: string | null;
  w: W;
  narration: CourseNarration;
  on: boolean;
  act: (op: string) => Action;
  ids: Record<string, string>;
}) {
  if (narration.lessons === 0) return null;
  const rest = narration.lessons - narration.made - narration.waiting;
  const facts = [
    fillWords(w.courseState, { made: narration.made, lessons: narration.lessons }),
    narration.waiting > 0 ? fillWords(w.courseWaiting, { n: narration.waiting }) : null,
    narration.stale > 0 ? fillWords(w.courseStale, { n: narration.stale }) : null,
    narration.failed > 0 ? fillWords(w.courseFailed, { n: narration.failed }) : null,
  ].filter(Boolean);
  return (
    <Card>
      <div className="flex flex-col gap-3 p-5" data-course-narration>
        <h2 className="text-title">{w.course}</h2>
        <p className="text-sm text-muted">{w.courseIntro}</p>
        {narration.made + narration.waiting + narration.stale + narration.failed > 0 && <p className="text-body text-ink-2">{facts.join(" ")}</p>}
        {narration.waiting > 0 && <RefreshWhile seconds={5} />}
        {!on ? (
          <p className="text-body text-muted">{w.off}</p>
        ) : rest > 0 ? (
          <NarrationForm
            action={act("narrate")}
            ids={ids}
            submit={narration.made === 0 ? w.courseMake : w.courseRest}
            primary
            voices={voiceChoices(lang, storeLocale, w)}
            voice={narration.voice}
            rate={0}
            rates={rateChoices(w)}
            words={w}
          />
        ) : (
          narration.waiting === 0 && (
            <>
              <p className="text-body text-ink-2">{w.courseDone}</p>
              <NarrationForm
                action={act("narrate.all")}
                ids={ids}
                submit={w.courseVoice}
                primary={false}
                voices={voiceChoices(lang, storeLocale, w)}
                voice={narration.voice}
                rate={0}
                rates={rateChoices(w)}
                words={w}
              />
            </>
          )
        )}
      </div>
    </Card>
  );
}

/** A lesson's mark in the course's list, or null. */
export const lessonNarrationMark = (w: W, mark: CourseNarration["marks"][string] | undefined): string | null =>
  mark === "made" ? w.mark : mark === "waiting" ? w.markWaiting : mark === "stale" ? w.markStale : null;

