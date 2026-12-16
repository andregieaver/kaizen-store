import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { certificateDue, certificateName, isCertificateToken, newCertificateToken } from "@/lib/course-certificates";

import { learnerProgress, siteCourse, type SiteCourse } from "./course-site";
import { getCustomer } from "./customers";
import { log } from "./log";
import { col, typedRow } from "./typed-rows";

/**
 * Certificates of courses (D1019, `docs/courses.md` C5.4). One is made when a signed-in learner has done every lesson and passed every quiz
 * of a course that gives them (`certificateDue()`): after the lesson marked done that finishes it, the quiz passed that does, or their press
 * on *Get your certificate* (a learner who finished before certificates were made, or before the owner turned them on). Its page is reached
 * by its token alone; the learner corrects its name, the owner withdraws it or gives it back.
 */

export type LearnerCertificate = { token: string; withdrawn: boolean };

/** The learner's certificate of a course, made now when it is due and they have none. Null: not due, or not signed in. */
export async function issueIfDue(store: { id: string; timeZone: string }, course: SiteCourse, customer: { id: string; name: string | null }): Promise<LearnerCertificate | null> {
  const { done, passed } = await learnerProgress(store, course);
  if (!certificateDue(course, done, passed).due) return learnerCertificate(store.id, course.id, customer.id);
  const made = await typedRow(
    z.object({ token: col.text }),
    sql`
      insert into commerce.course_certificates (store_id, course_id, customer_id, token, name, course_title)
      values (${store.id}::uuid, ${course.id}::uuid, ${customer.id}::uuid, ${newCertificateToken()}, ${certificateName(customer.name)}, ${course.title})
      on conflict (store_id, course_id, customer_id) do nothing
      returning token
    `,
  );
  if (made) log("info", "course.certificate_made", { storeId: store.id, courseId: course.id });
  return made ? { token: made.token, withdrawn: false } : learnerCertificate(store.id, course.id, customer.id);
}

/** *Get your certificate* on a course's page: the store's signed-in learner's, made if it is due. */
export async function claimCertificate(store: { id: string; timeZone: string }, courseSlug: string): Promise<LearnerCertificate | null> {
  const [course, customer] = await Promise.all([siteCourse(store.id, courseSlug), getCustomer(store.id)]);
  return course && customer ? issueIfDue(store, course, customer) : null;
}

export async function learnerCertificate(storeId: string, courseId: string, customerId: string): Promise<LearnerCertificate | null> {
  return typedRow(
    z.object({ token: col.text, withdrawn: col.bool }),
    sql`select token, withdrawn_at is not null as withdrawn from commerce.course_certificates
         where store_id = ${storeId}::uuid and course_id = ${courseId}::uuid and customer_id = ${customerId}::uuid`,
  );
}

export type CertificatePage = {
  name: string | null;
  courseTitle: string;
  courseSlug: string;
  issuedAt: string;
  withdrawn: boolean;
  /** Whether the reader is the learner it is of (signed in): they may correct its name. */
  mine: boolean;
};

/** A certificate's page, by its token (the whole access). Null: no such certificate in this store. */
export async function certificateByToken(storeId: string, token: string): Promise<CertificatePage | null> {
  if (!isCertificateToken(token)) return null;
  const [row, customer] = await Promise.all([
    typedRow(
      z.object({ name: col.text.nullable(), course_title: col.text, course_slug: col.text, issued_at: col.timestamp, withdrawn: col.bool, customer_id: col.uuid }),
      sql`select c.name, c.course_title, co.slug as course_slug, c.issued_at, c.withdrawn_at is not null as withdrawn, c.customer_id
            from commerce.course_certificates c
            join commerce.courses co on co.store_id = c.store_id and co.id = c.course_id
           where c.store_id = ${storeId}::uuid and c.token = ${token}`,
    ),
    getCustomer(storeId),
  ]);
  if (!row) return null;
  return {
    name: row.name,
    courseTitle: row.course_title,
    courseSlug: row.course_slug,
    issuedAt: row.issued_at,
    withdrawn: row.withdrawn,
    mine: customer?.id === row.customer_id,
  };
}

/** The signed-in learner's correction of the name on their certificate. False: not theirs, withdrawn, or not a name. */
export async function renameCertificate(storeId: string, token: string, name: unknown): Promise<boolean> {
  const tidy = certificateName(name);
  const customer = await getCustomer(storeId);
  if (!tidy || !customer || !isCertificateToken(token)) return false;
  const changed = await typedRow(
    z.object({ token: col.text }),
    sql`update commerce.course_certificates set name = ${tidy}, renamed_at = now()
         where store_id = ${storeId}::uuid and token = ${token} and customer_id = ${customer.id}::uuid and withdrawn_at is null
         returning token`,
  );
  if (changed) log("info", "course.certificate_renamed", { storeId });
  return changed !== null;
}

/** The owner withdraws a learner's certificate (its page then shows nothing of it), or gives it back. False: there is none. */
export async function withdrawCertificate(storeId: string, courseId: string, customerId: string, withdraw: boolean): Promise<boolean> {
  const changed = await typedRow(
    z.object({ token: col.text }),
    sql`update commerce.course_certificates set withdrawn_at = ${withdraw ? sql`coalesce(withdrawn_at, now())` : sql`null`}
         where store_id = ${storeId}::uuid and course_id = ${courseId}::uuid and customer_id = ${customerId}::uuid
         returning token`,
  );
  if (changed) log("info", withdraw ? "course.certificate_withdrawn" : "course.certificate_restored", { storeId, courseId });
  return changed !== null;
}
