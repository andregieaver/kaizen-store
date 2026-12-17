import { closestCenter, pointerWithin, type CollisionDetection } from "@dnd-kit/core";
import { verticalListSortingStrategy, type SortingStrategy } from "@dnd-kit/sortable";

/**
 * Dragging a subtask from one task of a checklist to another (D1039). An opened task's subtasks join the list's one drag context, with
 * ids of their own kind (`subtask:`) beside the tasks' (`item:`) and the sections'. A subtask aims at subtasks first and then at tasks; a
 * task or a section never aims at a subtask.
 */

export const SUBTASK_DRAG = "subtask:";
export const ITEM_DRAG = "item:";
export const subtaskDragId = (id: string) => `${SUBTASK_DRAG}${id}`;
export const isSubtaskDrag = (id: string) => id.startsWith(SUBTASK_DRAG);
export const isItemDrag = (id: string) => id.startsWith(ITEM_DRAG);

/**
 * Where a subtask dropped on `overId` goes: onto a subtask, at that subtask's place; onto a task (open or folded), at its end. `null` when
 * nothing changes. `next` holds the subtasks of the tasks that changed; `ids` is the target task's in their new order.
 */
export function subtaskDrop<S extends { id: string }>(
  steps: Readonly<Record<string, readonly S[]>>,
  stepId: string,
  overId: string,
): { from: string; to: string; next: Record<string, S[]>; ids: string[] } | null {
  const ownerOf = (id: string) => Object.keys(steps).find((item) => steps[item].some((s) => s.id === id)) ?? null;
  const from = ownerOf(stepId);
  if (!from) return null;
  const step = steps[from].find((s) => s.id === stepId) as S;
  let to: string | null;
  let at: number;
  if (isSubtaskDrag(overId)) {
    const overStep = overId.slice(SUBTASK_DRAG.length);
    if (overStep === stepId) return null;
    to = ownerOf(overStep);
    if (!to) return null;
    at = steps[to].findIndex((s) => s.id === overStep);
  } else if (isItemDrag(overId)) {
    to = overId.slice(ITEM_DRAG.length);
    if (to === from) return null;
    at = steps[to]?.length ?? 0;
  } else {
    return null;
  }
  const next: Record<string, S[]> = {};
  if (to === from) {
    const list = steps[from].filter((s) => s.id !== stepId);
    list.splice(at, 0, step);
    next[from] = list;
  } else {
    next[from] = steps[from].filter((s) => s.id !== stepId);
    const list = [...(steps[to] ?? [])];
    list.splice(at, 0, step);
    next[to] = list;
  }
  return { from, to, next, ids: next[to].map((s) => s.id) };
}

/**
 * The list's collision detection: a subtask aims at the subtask under the pointer, else at the task under it (a drop at its end), else the
 * nearest subtask; a task or a section aims as before, never at a subtask.
 */
export const listCollisions: CollisionDetection = (args) => {
  const all = args.droppableContainers;
  if (!isSubtaskDrag(String(args.active.id))) return closestCenter({ ...args, droppableContainers: all.filter((c) => !isSubtaskDrag(String(c.id))) });
  const steps = all.filter((c) => isSubtaskDrag(String(c.id)));
  const onStep = pointerWithin({ ...args, droppableContainers: steps });
  if (onStep.length > 0) return onStep;
  const onItem = pointerWithin({ ...args, droppableContainers: all.filter((c) => isItemDrag(String(c.id))) });
  if (onItem.length > 0) return onItem;
  return closestCenter({ ...args, droppableContainers: steps });
};

/**
 * A list's sorting, only while the dragged row is one of its own and over one of its own: a subtask passing over the tasks, or over another
 * task's subtasks, moves nothing aside; the target task is lit instead.
 */
export const ownSorting: SortingStrategy = (args) => (args.activeIndex < 0 || args.overIndex < 0 ? null : verticalListSortingStrategy(args));
