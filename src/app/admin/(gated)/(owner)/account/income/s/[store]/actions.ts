"use server";

import { refresh } from "next/cache";

import type { assignmentInput, clientInput, taskInput, timeEntryInput, timeEntryNoteInput } from "@/lib/work-input-schema";
import { requireAccount, type Membership } from "@/server/auth";
import { checkPermission } from "@/server/permissions";
import { lookupCompany, searchCompanies, type BrregLookup, type BrregSearch } from "@/server/brreg";
import {
  createAssignment,
  createClient,
  createTask,
  deleteAssignment,
  deleteClient,
  deleteTask,
  reorderTasks,
  renameTask,
  setAssignmentStatus,
  setClientArchived,
  setTaskEstimate,
  setTaskStatus,
  updateAssignment,
  updateClient,
} from "@/server/work";
import { problem, type WorkResult } from "@/server/work-errors";
import {
  deleteTimeEntry,
  discardTimer,
  getRunningTimer,
  logTime,
  setEntryNote,
  startTimer,
  stopTimer,
  updateTimeEntry,
  type RunningTimer,
  type StoppedEntry,
} from "@/server/work-time";
import type { z } from "zod";
import { inWorkLang } from "@/lib/work-text";
import { actionAdminLang } from "@/server/admin-request-lang";

/**
 * Work's actions for clients, assignments, tasks, time and timers (docs/work.md
 * 7.2 WP3). Each is bound to the store's slug as its first argument and asks
 * `checkPermission()` itself (a layout's check does not stop a page or an action
 * running), then hands what the browser sent to the server function, which
 * checks it again with the shared schemas. They answer `{ ok: true }` (with
 * what was made) or `{ ok: false, problems }`, and refresh what is on screen.
 * Invoices and settings have their own action files.
 *
 * Nothing here is cached (Work's pages read per request), so there is no tag
 * to update; `refresh()` re-reads the page the person is on. The events go to
 * `work_events` from the server functions, and deleting a client is audited
 * there too.
 */

const OFF = "Income is switched off for this store, or your role has no access to it.";

/** The membership, for a store that has Work switched on (data is kept when it is off, but nothing changes). */
async function workMember(storeSlug: string): Promise<Membership | null> {
  const member = await checkPermission(storeSlug, "settings:write");
  return member?.store.workOn ? member : null;
}

/** The same for what only reads (the register lookups): a role that can see Work's settings area can ask. */
async function workReader(storeSlug: string): Promise<Membership | null> {
  const member = await checkPermission(storeSlug, "settings:read");
  return member?.store.workOn ? member : null;
}

/** Runs a change for a member of a store with Work on, and refreshes the page when it worked. */
async function change<T extends object>(
  storeSlug: string,
  run: (member: Membership) => Promise<WorkResult<T>>,
): Promise<WorkResult<T>> {
  const member = await workMember(storeSlug);
  if (!member) return problem(OFF);
  const result = await run(member);
  if (result.ok) refresh();
  return result;
}

// --- Clients -----------------------------------------------------------------------

export async function createClientAction(storeSlug: string, input: z.input<typeof clientInput>) {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => createClient(member, input));
})(),
    lang,
  );
}

export async function updateClientAction(storeSlug: string, clientId: string, input: z.input<typeof clientInput>) {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => updateClient(member, clientId, input));
})(),
    lang,
  );
}

/** Archives a client (or brings it back). Any member. */
export async function archiveClientAction(storeSlug: string, clientId: string, archived: boolean) {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => setClientArchived(member, clientId, archived));
})(),
    lang,
  );
}

/** Deletes a client that has no history. Owners only, and audited. */
export async function deleteClientAction(storeSlug: string, clientId: string) {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => deleteClient(member, clientId));
})(),
    lang,
  );
}

// --- Assignments --------------------------------------------------------------------

export async function createAssignmentAction(storeSlug: string, input: z.input<typeof assignmentInput>) {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => createAssignment(member, input));
})(),
    lang,
  );
}

export async function updateAssignmentAction(
  storeSlug: string,
  assignmentId: string,
  input: z.input<typeof assignmentInput>,
) {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => updateAssignment(member, assignmentId, input));
})(),
    lang,
  );
}

export async function setAssignmentStatusAction(
  storeSlug: string,
  assignmentId: string,
  status: "active" | "paused" | "done",
) {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => setAssignmentStatus(member, assignmentId, status));
})(),
    lang,
  );
}

export async function deleteAssignmentAction(storeSlug: string, assignmentId: string) {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => deleteAssignment(member, assignmentId));
})(),
    lang,
  );
}

// --- Tasks -----------------------------------------------------------------------------

export async function createTaskAction(storeSlug: string, input: z.input<typeof taskInput>) {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => createTask(member, input));
})(),
    lang,
  );
}

export async function renameTaskAction(storeSlug: string, taskId: string, title: string) {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => renameTask(member, taskId, title));
})(),
    lang,
  );
}

export async function setTaskStatusAction(storeSlug: string, taskId: string, status: "open" | "done") {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => setTaskStatus(member, taskId, status));
})(),
    lang,
  );
}

/** Sets a task's estimate in minutes; null takes it away. */
export async function setTaskEstimateAction(storeSlug: string, taskId: string, minutes: number | null) {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => setTaskEstimate(member, taskId, minutes));
})(),
    lang,
  );
}

export async function reorderTasksAction(storeSlug: string, assignmentId: string, orderedIds: string[]) {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => reorderTasks(member, assignmentId, orderedIds));
})(),
    lang,
  );
}

export async function deleteTaskAction(storeSlug: string, taskId: string) {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => deleteTask(member, taskId));
})(),
    lang,
  );
}

// --- Time entries -----------------------------------------------------------------------

/** Logs time for the signed-in member. The minutes come from `parseDuration()` in the browser and are checked again. */
export async function logTimeAction(storeSlug: string, input: z.input<typeof timeEntryInput>) {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => logTime(member, input));
})(),
    lang,
  );
}

/** Changes an entry. Owners any entry, admins their own. */
export async function updateTimeEntryAction(storeSlug: string, entryId: string, input: z.input<typeof timeEntryInput>) {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => updateTimeEntry(member, entryId, input));
})(),
    lang,
  );
}

export async function setEntryNoteAction(
  storeSlug: string,
  entryId: string,
  input: z.input<typeof timeEntryNoteInput>,
) {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => setEntryNote(member, entryId, input));
})(),
    lang,
  );
}

/** Deletes an entry that is not on an invoice. Owners any entry, admins their own. */
export async function deleteTimeEntryAction(storeSlug: string, entryId: string) {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => deleteTimeEntry(member, entryId));
})(),
    lang,
  );
}

// --- Timers ------------------------------------------------------------------------------

/** Starts the member's timer in this store, stopping and logging the one that was running, in whichever of their stores. */
export async function startTimerAction(
  storeSlug: string,
  assignmentId: string,
  taskId: string | null = null,
): Promise<WorkResult<{ startedAt: string; stopped: StoppedEntry | null }>> {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => startTimer(member, { assignmentId, taskId }));
})(),
    lang,
  );
}

/** Stops the member's timer (`forAccountId`: someone else's, owners only). Nothing running answers `entry: null`. */
export async function stopTimerAction(
  storeSlug: string,
  options: { note?: string | null; forAccountId?: string } = {},
): Promise<WorkResult<{ entry: StoppedEntry | null; capped: boolean }>> {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => stopTimer(member, options));
})(),
    lang,
  );
}

/** Throws away the member's own running timer without logging it. Nothing running answers `discarded: false`. */
export async function discardTimerAction(storeSlug: string): Promise<WorkResult<{ discarded: boolean }>> {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  return change(storeSlug, (member) => discardTimer(member));
})(),
    lang,
  );
}

/**
 * The signed-in person's running timer, in whichever of their stores it runs (D123), for the shell that wants to look
 * again (a read: nothing is refreshed). It needs no store: the timer is theirs.
 */
export async function runningTimerAction(): Promise<RunningTimer | null> {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  const account = await requireAccount();
  return getRunningTimer(account.id);
})(),
    lang,
  );
}

/**
 * A Norwegian company from the register (Brønnøysundregistrene) by organisation number, to fill in a client's
 * details (`src/server/brreg.ts`). Only members of a store with Work on may ask, so this is not an open proxy;
 * only the number goes to the registry.
 */
export async function lookupCompanyAction(storeSlug: string, input: string): Promise<BrregLookup> {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  if (!(await workReader(storeSlug))) return { ok: false, reason: "unavailable" };
  return lookupCompany(String(input).slice(0, 60));
})(),
    lang,
  );
}

/** The same by name: up to eight companies to choose from. */
export async function searchCompaniesAction(storeSlug: string, input: string): Promise<BrregSearch> {
  const lang = await actionAdminLang();
  return inWorkLang(
    await (async () => {
  if (!(await workReader(storeSlug))) return { ok: false, reason: "unavailable" };
  return searchCompanies(String(input).slice(0, 120));
})(),
    lang,
  );
}
