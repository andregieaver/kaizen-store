import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { EmptyState, PageHeader } from "@/components/admin/ui";
import { adminLangOf } from "@/lib/admin-lang";
import { COURSES_WORDS } from "@/lib/admin-words/courses";
import { HOUSE_SLUG } from "@/lib/house-routing";
import { passMembership, requirePlatformReader } from "@/server/auth";
import { memberCan } from "@/server/permissions";

export const metadata: Metadata = { title: "Courses" };

/**
 * Kaizena Flow's own academy (D995, `docs/courses.md`). Its courses live in its store, as its projects do (D904): this entry opens
 * that store's Courses for someone on its team, and says how to be added for anyone else. The store's page switches the feature on if
 * it is off.
 */
export default async function PlatformCoursesPage() {
  // Per request: admin pages never read the database while the site is built.
  await connection();
  const account = await requirePlatformReader();
  const member = await passMembership(HOUSE_SLUG, account.id);
  if (member && memberCan(member, "courses:read")) redirect(`/admin/${HOUSE_SLUG}/courses`);
  const w = COURSES_WORDS[adminLangOf(account.adminLocale)];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={w.title} />
      <EmptyState title={w.elsewhere}>{w.notMember}</EmptyState>
    </div>
  );
}
