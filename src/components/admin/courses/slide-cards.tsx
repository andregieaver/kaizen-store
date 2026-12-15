import { ButtonForm, SlidesForm } from "@/components/admin/courses/course-forms";
import { Card } from "@/components/admin/ui";
import { fillWords } from "@/lib/admin-fill";
import type { CoursesMessages } from "@/lib/admin-messages/courses.en";
import { slidesOutline, slideTimes, type Slide } from "@/lib/slides";

/**
 * The slide cards (D1002, `docs/courses.md`): a course's (show each lesson's slides on the site, or hide them) and a lesson's (its slides as
 * learners see them, whether they turn with the reading aloud, and Lisa's own outline under Customise). Server parts: the forms are the client's.
 */

type Action = Parameters<typeof ButtonForm>[0]["action"];
type W = CoursesMessages["slides"];

/** How many slides the lesson card draws before it says how many more there are. */
const DRAWN = 6;

/** A slide drawn small, as on the site: its title and points on a 16:9 card. */
function SlideThumb({ slide, n }: { slide: Slide; n: number }) {
  return (
    <li className="flex aspect-video flex-col gap-1.5 overflow-hidden rounded-lg border border-line bg-sunken p-3" data-slide-thumb={n}>
      <p className="line-clamp-2 text-sm font-medium text-ink">{slide.title}</p>
      {slide.points.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-4 text-xs text-ink-2">
          {slide.points.slice(0, 4).map((point, i) => (
            // The clamp on the words, not the item: a clamped item loses its bullet.
            <li key={i}>
              <span className="line-clamp-1">{point}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** A course's card on its admin page: one button that shows or hides every lesson's slides. */
export function CourseSlidesCard({ w, on, act, ids }: { w: W; on: boolean; act: (op: string) => Action; ids: Record<string, string> }) {
  return (
    <Card>
      <div className="flex flex-col gap-3 p-5" data-course-slides={on ? "on" : "off"}>
        <h2 className="text-title">{w.title}</h2>
        <p className="text-sm text-muted">{w.courseIntro}</p>
        {on && <p className="text-body text-ink-2">{w.shown}</p>}
        <div>
          <ButtonForm action={act(on ? "slides.hide" : "slides.show")} ids={ids} label={on ? w.hide : w.show} variant={on ? "secondary" : "primary"} />
        </div>
      </div>
    </Card>
  );
}

/** A lesson's card on its admin page. `slides` are those the site shows: the lesson's own, else made from its text. */
export function LessonSlidesCard({
  w,
  courseOn,
  slides,
  own,
  marks,
  act,
  ids,
}: {
  w: W;
  courseOn: boolean;
  slides: Slide[];
  own: boolean;
  /** The reading's parts (`course_narrations.marks`); null: no reading, or one read before parts were kept. */
  marks: number[] | null | undefined;
  act: (op: string) => Action;
  ids: Record<string, string>;
}) {
  const follows = slideTimes(slides, marks ?? null) !== null;
  const reading = marks === undefined ? null : follows ? w.follow : marks ? fillWords(w.byHand, { parts: marks.length, slides: slides.length }) : w.readAgain;
  return (
    <Card>
      <div className="flex flex-col gap-4 p-5" data-lesson-slides={courseOn ? (own ? "own" : "text") : "off"}>
        <div className="flex flex-col gap-1">
          <h2 className="text-title">{w.title}</h2>
          <p className="text-sm text-muted">{w.lessonIntro}</p>
        </div>
        {!courseOn ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-body text-ink-2">{w.off}</p>
            <ButtonForm action={act("slides.show")} ids={{ course: ids.course }} label={w.show} variant="primary" />
          </div>
        ) : (
          <>
            <ol className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {slides.slice(0, DRAWN).map((slide, i) => (
                <SlideThumb key={i} slide={slide} n={i + 1} />
              ))}
            </ol>
            {slides.length > DRAWN && <p className="text-sm text-muted">{fillWords(w.more, { n: slides.length - DRAWN })}</p>}
            <p className="text-body text-ink-2">{[own ? w.own : w.fromText, reading].filter(Boolean).join(" ")}</p>
            <details>
              <summary className="cursor-pointer text-sm text-ink-2">{w.customise}</summary>
              <div className="flex flex-col gap-3 pt-3">
                <SlidesForm action={act("lesson.slides")} ids={ids} outline={slidesOutline(slides)} words={w} />
                {own && (
                  <div>
                    <ButtonForm action={act("lesson.slides.reset")} ids={ids} label={w.reset} />
                  </div>
                )}
              </div>
            </details>
          </>
        )}
      </div>
    </Card>
  );
}
