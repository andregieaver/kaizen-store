import type { ChecklistFeatures } from "./projects-features";
import type { StatusBucket } from "./projects-model";

/**
 * A checklist as a board (D1040): a column per status of the list, a card per task. Offered only where the list's tasks carry statuses,
 * since the columns are the statuses.
 */
export function boardOffered(features: Pick<ChecklistFeatures, "status">, statusCount: number): boolean {
  return features.status && statusCount > 0;
}

/**
 * The board's columns in the statuses' order, each with its tasks in the order given (the list's). A task with no status, or with one the
 * list no longer has, is in the first column, where a new task starts. An archived status has a column only while a task is in it.
 */
export function boardColumns<S extends { id: string; bucket: StatusBucket }, T extends { statusId: string | null }>(
  statuses: readonly S[],
  tasks: readonly T[],
): { status: S; tasks: T[] }[] {
  const columns = statuses.map((status) => ({ status, tasks: [] as T[] }));
  const first = columns.find((c) => c.status.bucket !== "archived") ?? columns[0];
  if (!first) return [];
  for (const task of tasks) (columns.find((c) => c.status.id === task.statusId) ?? first).tasks.push(task);
  return columns.filter((c) => c.status.bucket !== "archived" || c.tasks.length > 0);
}
