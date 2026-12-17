import { requireExtension } from "@/components/admin/extension-off";
import { requireFeature } from "@/components/admin/feature-off";
import { requirePermission } from "@/server/permissions";

import { ChecklistPage, checklistMetadata } from "../checklist-screen";

export const metadata = checklistMetadata;

/** A checklist shown as a board of its statuses (D1040), drawn the whole width; one shown as a list is sent to its own address. */
export default async function ChecklistBoardPage({ params }: PageProps<"/admin/[store]/checklists/[checklistId]/board">) {
  const { store, checklistId } = await params;
  const member = await requirePermission(store, "projects:read");
  // Projects is a paid extension (D904): an account without it sees what it is and how to add it.
  const notInAccount = requireExtension(member, "projects");
  if (notInAccount) return notInAccount;
  const off = requireFeature(member, "projects");
  if (off) return off;
  return <ChecklistPage member={member} checklistId={checklistId} view="board" />;
}
