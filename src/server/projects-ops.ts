import "server-only";

import type { ProjectsOp } from "@/lib/projects-ops";

import type { Membership } from "./auth";
import * as projects from "./projects";
import * as comments from "./projects-comments";
import * as statusNotes from "./projects-status-notes";
import * as deals from "./projects-deals";
import type { ProjectsResult } from "./projects-errors";
import * as items from "./projects-items";
import * as labels from "./projects-labels";
import * as lists from "./projects-lists";
import * as sources from "./projects-sources";
import * as reminders from "./projects-reminders";
import * as statuses from "./projects-statuses";
import * as work from "./projects-work";

/**
 * Runs one checked operation of a projects or checklists screen (D903) through the module that owns it. Each writer checks the member's
 * right again and names the store in every statement; this only routes.
 */
export async function runProjectsOp(
  member: Membership,
  op: ProjectsOp,
  context: { followUps: string },
): Promise<ProjectsResult<{ id?: string; count?: number }>> {
  switch (op.op) {
    case "project.update":
      return projects.updateProject(member, op.id, op.patch);
    case "project.review":
      return projects.reviewProject(member, op.id);
    case "project.reorder":
      return projects.reorderProjects(member, op.ids);
    case "project.delete":
      return projects.deleteProject(member, op.id);
    case "project.link":
      return projects.linkChecklist(member, op.projectId, op.checklistId);
    case "project.unlink":
      return projects.unlinkChecklist(member, op.projectId, op.checklistId);
    case "project.reorderLists":
      return projects.reorderProjectChecklists(member, op.projectId, op.ids);
    case "project.stage":
      return projects.setItemStage(member, op.projectId, op.itemId, op.stageId);
    case "list.update":
      return lists.updateChecklist(member, op.id, op.patch);
    case "list.mode":
      return lists.setChecklistMode(member, op.id, { isAdvanced: op.isAdvanced, features: op.features, isRoutine: op.isRoutine, asTemplate: op.asTemplate, primaryProjectId: op.primaryProjectId });
    case "list.view":
      return lists.setChecklistView(member, op.id, op.view);
    case "list.reset": {
      const result = await lists.resetChecklist(member, op.id);
      return result.ok ? { ok: true, count: result.reset } : result;
    }
    case "list.duplicate":
      return lists.duplicateChecklist(member, op.id, op.title);
    case "list.delete":
      return lists.deleteChecklist(member, op.id);
    case "list.reorder":
      return lists.reorderChecklists(member, op.ids);
    case "list.fold":
      return lists.setFold(member, op.id, op.sectionId, op.folded);
    case "project.fromDeal":
      return deals.startDealProject(member, op);
    case "list.assignment":
      return work.setListAssignment(member, op);
    case "item.logTime":
      return work.logTaskTime(member, op);
    case "reminder.add":
      // The server's own input reads what it knows and leaves the op's name.
      return reminders.addReminder(member, op);
    case "reminder.delete":
      return reminders.deleteReminder(member, op.id);
    case "item.addFrom":
      return sources.addSourceTask(member, op, context.followUps);
    case "item.add": {
      if (op.titles.length === 1) return items.addItem(member, op.checklistId, { title: op.titles[0], statusId: op.statusId });
      const result = await items.addItems(member, op.checklistId, op.titles);
      return result.ok ? { ok: true, count: result.added } : result;
    }
    case "item.update":
      return items.updateItem(member, op.id, op.patch);
    case "item.done":
      return items.setItemDone(member, op.id, op.done);
    case "item.skip":
      return items.skipItem(member, op.id);
    case "item.restore":
      return items.restoreItem(member, op.id, op.moment);
    case "item.archive":
      return counted(await items.setItemArchived(member, op.ids, op.archived));
    case "item.delete":
      return counted(await items.deleteItems(member, op.ids));
    case "item.status":
      return counted(await items.setItemsStatus(member, op.ids, op.statusId));
    case "item.move":
      return counted(await items.moveItems(member, op.ids, op.checklistId));
    case "entries.reorder":
      return items.reorderEntries(member, op.checklistId, op.entries);
    case "section.add":
      return items.addSection(member, op.checklistId, op.title);
    case "section.rename":
      return items.renameSection(member, op.id, op.title);
    case "section.delete":
      return items.deleteSection(member, op.id);
    case "subtask.add":
      return items.addSubtask(member, op.itemId, { title: op.title });
    case "subtask.update":
      return items.updateSubtask(member, op.id, op.patch);
    case "subtask.reorder":
      return items.reorderSubtasks(member, op.itemId, op.ids);
    case "subtask.move":
      return items.moveSubtaskToItem(member, op.id, op.toItemId, op.ids);
    case "subtask.delete":
      return items.deleteSubtask(member, op.id);
    case "subtask.promote":
      return items.promoteSubtask(member, op.id);
    case "status.add":
      return statuses.addStatus(member, op.kind, op.scopeId, op.input);
    case "status.update":
      return statuses.updateStatus(member, op.kind, op.id, op.input);
    case "status.reorder":
      return statuses.reorderStatuses(member, op.kind, op.scopeId, op.ids);
    case "status.delete":
      return statuses.deleteStatus(member, op.kind, op.id, op.replacementId);
    case "status.useOwn":
      return statuses.useOwnStatuses(member, op.kind, op.scopeId);
    case "status.useStore":
      return statuses.useStoreStatuses(member, op.kind, op.scopeId);
    case "label.add":
      return labels.addLabel(member, op.kind, op.input);
    case "label.update":
      return labels.updateLabel(member, op.id, op.input);
    case "label.delete":
      return labels.deleteLabel(member, op.id);
    case "label.reorder":
      return labels.reorderLabels(member, op.kind, op.ids);
    case "comment.add":
      return comments.addComment(member, op.itemId, op.body);
    case "comment.edit":
      return comments.editComment(member, op.id, op.body);
    case "comment.delete":
      return comments.deleteComment(member, op.id);
    case "statusNote.add":
      return statusNotes.addStatusNote(member, op.itemId, op.body);
    case "statusNote.delete":
      return statusNotes.deleteStatusNote(member, op.id);
  }
}

const counted = (result: ProjectsResult<{ changed: number }>): ProjectsResult<{ count: number }> => (result.ok ? { ok: true, count: result.changed } : result);
