import { requireExtension } from "@/components/admin/extension-off";
import { requireFeature } from "@/components/admin/feature-off";
import { requirePermission } from "@/server/permissions";

import { ChecklistPage, checklistMetadata } from "./checklist-screen";

export const metadata = checklistMetadata;

/** A checklist shown as a list (D903); one shown as a board is sent to `/board` (D1040). */
export default async function ChecklistListPage({ params }: PageProps<"/admin/[store]/checklists/[checklistId]">) {
  const { store, checklistId } = await params;
  const member = await requirePermission(store, "projects:read");
  // Projects is a paid extension (D904): an account without it sees what it is and how to add it.
  const notInAccount = requireExtension(member, "projects");
  if (notInAccount) return notInAccount;
  const off = requireFeature(member, "projects");
  if (off) return off;
  return <ChecklistPage member={member} checklistId={checklistId} view="list" />;
}
