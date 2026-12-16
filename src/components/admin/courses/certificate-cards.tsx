import { ButtonForm, DeleteForm } from "@/components/admin/courses/course-forms";
import { Card, Chip } from "@/components/admin/ui";
import { countWords, fillWords } from "@/lib/admin-fill";
import type { CoursesMessages } from "@/lib/admin-messages/courses.en";

/**
 * Certificates in the admin (D1019, `docs/courses.md` C5.4): the course's card (on by default: one button turns them off or on) and a student's
 * certificate on the Students tab (a chip, its page, and Withdraw or Give it back). Server parts: the forms are the client's.
 */

type Action = Parameters<typeof ButtonForm>[0]["action"];
type W = CoursesMessages["certificates"];

/** A course's card on its admin page: whether learners who finish get a certificate, and how many have one. */
export function CourseCertificatesCard({ w, on, given, act, ids }: { w: W; on: boolean; given: number; act: (op: string) => Action; ids: Record<string, string> }) {
  return (
    <Card>
      <div className="flex flex-col gap-3 p-5" data-course-certificates={on ? "on" : "off"}>
        <h2 className="text-title">{w.title}</h2>
        <p className="text-sm text-muted">{w.intro}</p>
        <p className="text-body text-ink-2">
          {on ? w.on : w.off}
          {given > 0 && ` ${countWords(given, w.given)}`}
        </p>
        <div>
          <ButtonForm action={act(on ? "certificates.off" : "certificates.on")} ids={ids} label={on ? w.turnOff : w.turnOn} variant={on ? "secondary" : "primary"} />
        </div>
        {on && given > 0 && <p className="text-sm text-muted">{w.offNote}</p>}
      </div>
    </Card>
  );
}

/** A student's certificate on the Students tab: its chip, a link to its page (for a member who may see customers) and, for one who may change courses, Withdraw or Give it back. */
export function StudentCertificate({
  w,
  certificate,
  href,
  who,
  act,
  ids,
}: {
  w: W;
  certificate: { withdrawn: boolean };
  href: string | null;
  who: string;
  act: ((op: string) => Action) | null;
  ids: Record<string, string>;
}) {
  return (
    <span className="flex flex-wrap items-center gap-2" data-student-certificate={certificate.withdrawn ? "withdrawn" : "given"}>
      <Chip signal={certificate.withdrawn ? "neutral" : "insight"}>{certificate.withdrawn ? w.withdrawn : `🎓 ${w.chip}`}</Chip>
      {href && !certificate.withdrawn && (
        <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm text-accent underline">
          {w.see}
        </a>
      )}
      {act &&
        (certificate.withdrawn ? (
          <ButtonForm action={act("certificate.restore")} ids={ids} label={w.restore} />
        ) : (
          <DeleteForm action={act("certificate.withdraw")} ids={ids} question={fillWords(w.withdrawQuestion, { who })} label={w.withdraw} confirm={w.withdraw} />
        ))}
    </span>
  );
}
