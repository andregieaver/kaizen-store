import { ButtonForm, PresenterForm, PresenterPlaceForm, type PresenterChoiceView } from "@/components/admin/courses/course-forms";
import { CourseMakingHead, type LessonMakingProps, LessonMakingState } from "@/components/admin/courses/making-parts";
import { voiceChoices } from "@/components/admin/courses/narration-cards";
import { Card } from "@/components/admin/ui";
import { adminDate } from "@/lib/admin-date";
import { fillWords } from "@/lib/admin-fill";
import type { AdminLang } from "@/lib/admin-lang";
import type { CoursesMessages } from "@/lib/admin-messages/courses.en";
import { clockOf, NARRATION_RATES, type NarrationRate } from "@/lib/narration";
import { minutesOf, PRESENTER_LESSON_SECONDS, PRESENTER_PLACES, PRESENTERS, presenterOf, presenterVoice } from "@/lib/presenter";
import type { CoursePresenter, LessonPresenter } from "@/server/course-presenter";

/**
 * The presenter cards (D1004, `docs/courses.md` C3b.3): a lesson's (watch what was made, make it again when the lesson changed, where the
 * presenter stands) and a course's (how many of its lessons are presented, and one button for the rest). Server parts: the forms are the
 * client's.
 */

type Action = Parameters<typeof PresenterForm>[0]["action"];
type W = CoursesMessages["presenter"];
type NW = CoursesMessages["narration"];

const RATE_WORDS: Record<NarrationRate, keyof NW["rates"]> = { [-20]: "slower", [-10]: "slow", 0: "normal", 10: "fast", 20: "faster" };

const presenterChoices = (w: W): PresenterChoiceView[] =>
  PRESENTERS.map((p) => ({ id: p.id, name: p.name, poses: p.poses.map((pose) => ({ id: pose, label: w.poses[pose as keyof W["poses"]] ?? pose })) }));
const placeChoices = (w: W) => PRESENTER_PLACES.map((value) => ({ value, label: w.places[value] }));
const rateChoices = (nw: NW) => NARRATION_RATES.map((value) => ({ value, label: nw.rates[RATE_WORDS[value]] }));
/** The voice shown chosen: none (the presenter's own) when it is the one the presenter speaks in by default. */
const chosenVoice = (presenter: string, voice: string, locale: string | null) => {
  const p = presenterOf(presenter);
  return p && presenterVoice(p, locale).id === voice ? "" : voice;
};

function Form({
  w,
  nw,
  lang,
  locale,
  action,
  ids,
  submit,
  primary,
  presenter,
  pose,
  voice,
  rate,
  place,
}: {
  w: W;
  nw: NW;
  lang: AdminLang;
  locale: string | null;
  action: Action;
  ids: Record<string, string>;
  submit: string;
  primary: boolean;
  presenter: string;
  pose: string;
  voice: string;
  rate: number;
  place: string;
}) {
  return (
    <PresenterForm
      action={action}
      ids={ids}
      submit={submit}
      primary={primary}
      presenters={presenterChoices(w)}
      presenter={presenter}
      pose={pose}
      voices={voiceChoices(lang, locale, nw)}
      voice={chosenVoice(presenter, voice, locale)}
      rate={rate}
      rates={rateChoices(nw)}
      places={placeChoices(w)}
      place={place}
      words={w}
    />
  );
}

/** A lesson's card on its admin page. */
export function LessonPresenterCard({
  member,
  lang,
  w,
  nw,
  presenter,
  hasText,
  on,
  left,
  act,
  ids,
}: LessonMakingProps<Action> & { w: W; nw: NW; presenter: LessonPresenter }) {
  const busy = presenter.state === "waiting" || presenter.state === "making";
  const locale = member.store.localization.locales[0] ?? null;
  const tooLong = presenter.estimate > PRESENTER_LESSON_SECONDS;
  return (
    <Card>
      <div className="flex flex-col gap-4 p-5" data-presenter={presenter.state ?? "none"}>
        <div className="flex flex-col gap-1">
          <h2 className="text-title">{w.title}</h2>
          <p className="text-sm text-muted">{w.intro}</p>
        </div>
        {presenter.url && (
          <div className="flex flex-col gap-2">
            <video controls preload="metadata" playsInline src={presenter.url} className="aspect-square w-full max-w-72 rounded-card bg-sunken" aria-label={w.title} />
            <p className="text-sm text-ink-2">
              {fillWords(w.made, {
                presenter: presenterOf(presenter.madePresenter ?? "")?.name ?? "",
                length: clockOf(presenter.seconds ?? 0),
                date: presenter.madeAt ? adminDate(member.store, presenter.madeAt, "day", lang) : "",
              })}{" "}
              {presenter.captions ? w.captions : w.noCaptions}
            </p>
          </div>
        )}
        <LessonMakingState
          busy={busy}
          waiting={w.waiting}
          failed={presenter.state === "failed" && presenter.problem ? w.failed[presenter.problem] : null}
          stale={presenter.stale ? w.stale : null}
          refresh={10}
          blocked={!on ? w.off : !hasText ? w.noText : tooLong ? fillWords(w.tooLong, { minutes: minutesOf(presenter.estimate) }) : null}
        >
          <Form
            w={w}
            nw={nw}
            lang={lang}
            locale={locale}
            action={act("lesson.present")}
            ids={ids}
            submit={presenter.state === null ? w.make : w.again}
            primary={presenter.state === null || presenter.stale || presenter.state === "failed"}
            presenter={presenter.presenter}
            pose={presenter.pose}
            voice={presenter.voice}
            rate={presenter.rate}
            place={presenter.place}
          />
          <p className="text-xs text-muted">{fillWords(w.cost, { minutes: minutesOf(presenter.estimate), left: Math.floor(left / 60) })}</p>
        </LessonMakingState>
        {presenter.url && !busy && (
          <div className="flex flex-wrap items-end gap-3">
            <PresenterPlaceForm action={act("lesson.presenter.place")} ids={ids} places={placeChoices(w)} place={presenter.place} words={w} />
            <ButtonForm action={act("lesson.presenter.remove")} ids={ids} label={w.remove} />
          </div>
        )}
        <p className="text-xs text-muted">{w.ai}</p>
      </div>
    </Card>
  );
}

/** A course's card: its lessons presented, and one button for those that are not (or the whole course by another presenter). */
export function CoursePresenterCard({
  lang,
  storeLocale,
  w,
  nw,
  presenter,
  on,
  left,
  act,
  ids,
}: {
  lang: AdminLang;
  storeLocale: string | null;
  w: W;
  nw: NW;
  presenter: CoursePresenter;
  on: boolean;
  left: number;
  act: (op: string) => Action;
  ids: Record<string, string>;
}) {
  if (presenter.lessons === 0) return null;
  const rest = presenter.lessons - presenter.made - presenter.waiting;
  const form = (op: string, submit: string, primary: boolean) => (
    <Form
      w={w}
      nw={nw}
      lang={lang}
      locale={storeLocale}
      action={act(op)}
      ids={ids}
      submit={submit}
      primary={primary}
      presenter={presenter.presenter}
      pose={presenter.pose}
      voice={presenter.voice}
      rate={0}
      place={presenter.place}
    />
  );
  return (
    <Card>
      <div className="flex flex-col gap-3 p-5" data-course-presenter>
        <CourseMakingHead counts={presenter} w={w} refresh={10} />
        {!on ? (
          <p className="text-body text-muted">{w.off}</p>
        ) : rest > 0 ? (
          <>
            {form("present", presenter.made === 0 ? w.courseMake : w.courseRest, true)}
            <p className="text-xs text-muted">{fillWords(w.cost, { minutes: minutesOf(presenter.todo), left: Math.floor(left / 60) })}</p>
          </>
        ) : (
          presenter.waiting === 0 && (
            <>
              <p className="text-body text-ink-2">{w.courseDone}</p>
              {presenter.made > 0 && <PresenterPlaceForm action={act("presenter.place")} ids={ids} places={placeChoices(w)} place={presenter.place} words={w} />}
              {form("present.all", w.courseAgain, false)}
            </>
          )
        )}
        <p className="text-xs text-muted">{w.ai}</p>
      </div>
    </Card>
  );
}

/** A lesson's mark in the course's list, or null. */
export const lessonPresenterMark = (w: W, mark: CoursePresenter["marks"][string] | undefined): string | null =>
  mark === "made" ? w.mark : mark === "waiting" ? w.markWaiting : mark === "stale" ? w.markStale : null;
