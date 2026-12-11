import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AssignmentStatusControl, DeleteAssignmentButton } from "@/components/admin/work/assignment-actions";
import { AssignmentSummaryCard } from "@/components/admin/work/assignment-detail";
import { EditAssignmentButton } from "@/components/admin/work/client-actions";
import { AssignmentInvoicesSlot, BillUnbilledTimeSlot } from "@/components/admin/work/invoice-slots";
import { TasksPanel } from "@/components/admin/work/tasks-panel";
import { TimePanel } from "@/components/admin/work/time-panel";
import { TimerToggle } from "@/components/admin/work/timer-controls";
import { Badge } from "@/components/admin/work/work-parts";
import { WorkOff } from "@/components/admin/work/work-off";
import { todayIn } from "@/lib/work-dates";
import { formDefaults, getAssignmentDetail, getClient, listClients } from "@/server/work";
import { listAssignmentChoices } from "@/server/work-choices";
import { listTimeEntries } from "@/server/work-time";
import { workBase } from "@/lib/work-paths";
import { memberCan, requirePermission } from "@/server/permissions";
import { PageHeader } from "@/components/admin/ui";
import { workWords } from "@/server/work-words";
import { workText } from "@/lib/work-text";
import { AdminLink } from "@/components/admin/ui/link";
import { countWords } from "@/lib/admin-fill";
import { adminLangOf } from "@/lib/admin-lang";
import { PROJECT_SOURCES_WORDS } from "@/lib/admin-words/project-sources";
import { projectsOn } from "@/lib/extensions";
import { listsOfAssignment } from "@/server/projects-work";

export const metadata: Metadata = { title: "Assignment" };

const ENTRY_LIMIT = 500;

/**
 * One assignment (D122): its progress against the estimate, its tasks, the time
 * logged on it and a timer to start on it or any task. Any member works on an
 * assignment; owners change any time entry, others their own.
 */
export default async function WorkAssignmentPage({
  params,
}: PageProps<"/admin/account/income/s/[store]/assignments/[assignmentId]">) {
  await workWords();
  const tw = workText().pageStoreAssignmentsAssignmentIdPage;
  const { store: slug, assignmentId } = await params;
  const staffer = await requirePermission(slug, "settings:read");
  const { store, account } = staffer;
  const off = (await workWords()).w.off;
  if (!store.workOn) return <WorkOff storeSlug={store.slug} title={off.titles.assignment} words={off} />;
  const assignment = await getAssignmentDetail(store.id, assignmentId);
  if (!assignment) notFound();

  const s = assignment.summary;
  const untouched = s.loggedMinutes === 0 && assignment.draftInvoiceId === null && assignment.issuedInvoices === 0;
  // Projects' pair (D904 P8.3d): the checklists whose time comes here, while the store has Projects and the person may read it.
  const withProjects = projectsOn(store) && memberCan(staffer, "projects:read");
  const [entries, choices, defaults, client, clients, lists] = await Promise.all([
    listTimeEntries(store.id, { assignmentId, limit: ENTRY_LIMIT }),
    listAssignmentChoices(store.id, [assignmentId]),
    formDefaults(store),
    getClient(store.id, assignment.clientId),
    untouched ? listClients(store.id) : Promise.resolve([]),
    withProjects ? listsOfAssignment(store.id, assignmentId) : Promise.resolve([]),
  ]);
  const pw = PROJECT_SOURCES_WORDS[adminLangOf(account.adminLocale)].work;
  const choice = choices.find((c) => c.id === assignment.id);
  if (!choice) notFound();

  const base = workBase(store.slug);
  const locale = store.markets[0]?.locale ?? "en";
  const today = todayIn(store.timeZone);
  const viewer = { accountId: account.id, owner: memberCan(staffer, "owner") };
  const target = {
    storeSlug: store.slug,
    storeName: store.name,
    assignmentId: assignment.id,
    assignmentName: assignment.name,
    clientId: assignment.clientId,
    clientName: assignment.clientName,
    taskId: null,
    taskTitle: null,
  };
  // Where it could move: the clients in use, and the one it is with even if that one is archived.
  const moveTo = [
    ...clients.map(({ id, name }) => ({ id, name })),
    ...(clients.some((c) => c.id === assignment.clientId)
      ? []
      : [{ id: assignment.clientId, name: assignment.clientName }]),
  ];
  const STATUS_TONE = { active: "good", paused: "warn", done: "neutral" } as const;
  const STATUS_TEXT = { active: "Active", paused: "Paused", done: "Done" } as const;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: `${base}/clients/${assignment.clientId}`, label: assignment.clientName }}
        title={assignment.name}
        status={
          <>
            <Badge tone={STATUS_TONE[assignment.status]}>{STATUS_TEXT[assignment.status]}</Badge>
            {s.invoiced && <Badge tone="good">{tw.invoiced}</Badge>}
          </>
        }
        actions={
          <>
            <AssignmentStatusControl storeSlug={store.slug} assignmentId={assignment.id} status={assignment.status} />
            <TimerToggle target={target} subject={assignment.name} className="min-h-10" />
            <EditAssignmentButton
              storeSlug={store.slug}
              clientId={assignment.clientId}
              currency={assignment.currency}
              clientRateMinor={client?.defaultHourlyRateMinor ?? null}
              locale={locale}
              assignment={assignment}
              estimateAlert={defaults.estimateAlert}
              moveTo={untouched ? moveTo : undefined}
            />
          </>
        }
      />

      <AssignmentSummaryCard assignment={assignment} base={base} locale={locale} />

      <BillUnbilledTimeSlot
        storeSlug={store.slug}
        scope={{ assignmentId: assignment.id }}
        currency={assignment.currency}
        locale={locale}
        unbilledMinutes={s.unbilledMinutes}
        unbilledAmountMinor={s.unbilledAmountMinor}
      />

      <TasksPanel
        storeSlug={store.slug}
        assignmentId={assignment.id}
        assignmentName={assignment.name}
        clientId={assignment.clientId}
        clientName={assignment.clientName}
        tasks={assignment.tasks}
        alertMinutes={assignment.estimateAlertMinutes}
        choice={choice}
        today={today}
      />

      <TimePanel
        storeSlug={store.slug}
        choice={choice}
        entries={entries.entries}
        today={today}
        viewer={viewer}
        locale={locale}
        truncated={entries.totals.count > entries.entries.length}
      />

      {lists.length > 0 && (
        <section aria-labelledby="assignment-lists" className="flex flex-col gap-3" data-assignment-lists>
          <h2 id="assignment-lists" className="text-title text-ink">
            {pw.heading}
          </h2>
          <p className="text-sm text-muted">{pw.hint}</p>
          <ul className="flex flex-col divide-y divide-line rounded-panel border border-line bg-card text-sm">
            {lists.map((l) => (
              <li key={l.id} className="flex flex-wrap items-baseline gap-x-3 px-4 py-3">
                <AdminLink href={`/admin/${store.slug}/checklists/${l.id}`} className="underline underline-offset-2">
                  {l.title}
                </AdminLink>
                <span className="text-muted tabular-nums">{countWords(l.open, pw.open)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <AssignmentInvoicesSlot
        storeSlug={store.slug}
        assignmentId={assignment.id}
        assignmentName={assignment.name}
        clientId={assignment.clientId}
        currency={assignment.currency}
        locale={locale}
        draftInvoiceId={assignment.draftInvoiceId}
        issuedInvoices={assignment.issuedInvoices}
        unbilledMinutes={s.unbilledMinutes}
        unbilledAmountMinor={s.unbilledAmountMinor}
      />

      <section aria-labelledby="delete-heading" className="flex flex-col gap-2 border-t border-line pt-4">
        <h2 id="delete-heading" className="text-title text-ink">
          {tw.deleteThisAssignment}
        </h2>
        <p className="text-sm text-muted">
          {tw.onlyAnAssignmentWith}
        </p>
        <DeleteAssignmentButton
          storeSlug={store.slug}
          assignmentId={assignment.id}
          clientId={assignment.clientId}
          name={assignment.name}
        />
      </section>
    </div>
  );
}
