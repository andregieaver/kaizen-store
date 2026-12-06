import { redirect } from "next/navigation";

import { wizardResume } from "@/lib/setup-path";
import { requireMemberAny } from "@/server/permissions";
import { getSetupProgress } from "@/server/setup";
import { setupPathOf } from "@/server/setup-path";

/** Resumes setup at the first of the store's steps (they follow its features, D178 step 6) that is not done yet, by the path's one rule (D939). */
export default async function SetupStart({ params }: PageProps<"/admin/[store]/setup">) {
  const { store } = await requireMemberAny((await params).store);
  const progress = await getSetupProgress(store);
  redirect(`/admin/${store.slug}/setup/${wizardResume(setupPathOf(store, progress))}`);
}
