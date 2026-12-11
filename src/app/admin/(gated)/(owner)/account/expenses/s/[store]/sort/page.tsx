import type { Metadata } from "next";

import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { field, hint, label } from "@/components/admin/data/ui";
import { CategorySelect, sortName } from "@/components/admin/expenses/parts";
import { Card, Chip, EmptyState, PageHeader } from "@/components/admin/ui";
import { countWords, fillWords } from "@/lib/admin-fill";
import { ruleWordsOf } from "@/lib/expenses";
import { formatMoney } from "@/lib/money";
import { plainWords } from "@/lib/recurring-costs";
import { formatStoreDay } from "@/lib/return-time";
import { canSuggest } from "@/server/expense-suggestions";
import { openBookOf } from "@/server/ledger";

import { storeExpenses } from "../../../store-view";
import { acceptSuggestionsAction, sortGroupAction, suggestAction, tieAction, uploadStatementAction } from "../actions";

export const metadata: Metadata = { title: "To sort" };

/** Groups shown at once: the largest; the rest follow as these are sorted. */
const SHOWN = 40;

/**
 * The bank's payments not sorted yet (D953), in groups of the same words, the largest first: one choice and one press sorts a group, and a
 * rule for its words sorts the same payments later. The AI may suggest a category for each group; the owner accepts them all in one press
 * or chooses. A single payment that is an expense added by hand is tied to it, so it is counted once. The bank's statement is uploaded here
 * (D956): into the books where the store keeps them, else for Expenses alone.
 */
export default async function ExpensesSortPage({ params }: PageProps<"/admin/account/expenses/s/[store]/sort">) {
  const { store } = await params;
  const { member, locale, w, view } = await storeExpenses(store);
  const slug = member.store.slug;
  const money = (minor: number) => formatMoney(minor, view.currency, locale);
  const s = w.sort;
  const groups = view.groups;
  const suggested = groups.filter((g) => g.guess !== null).length;
  const pendingSuggestions = view.rules.filter((r) => r.by === "ai").length;
  const [ai, books] = await Promise.all([groups.length > 0 ? canSuggest(member) : false, openBookOf(member.store.id).then((b) => b !== null)]);
  const u = w.upload;
  const upload = (
    <ActionForm action={uploadStatementAction.bind(null, slug)} className="flex flex-col items-start gap-3 text-left">
      <label className="flex w-full max-w-md flex-col gap-1">
        <span className={label}>{u.file}</span>
        <input name="file" type="file" required accept=".xml,.csv,.txt,text/xml,application/xml,text/csv" className={`${field} py-2`} />
        <span className={hint}>{books ? `${u.help} ${u.helpBooks}` : u.help}</span>
      </label>
      <SubmitButton>{u.button}</SubmitButton>
    </ActionForm>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={s.title} description={s.description} />
      {groups.length === 0 ? (
        <EmptyState title={s.none} action={<div id="upload">{upload}</div>}>
          {s.noneText}
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            {suggested > 0 && pendingSuggestions > 0 && (
              <ActionForm action={acceptSuggestionsAction.bind(null, slug)}>
                <SubmitButton>{countWords(pendingSuggestions, s.acceptAll)}</SubmitButton>
              </ActionForm>
            )}
            {ai ? (
              <ActionForm action={suggestAction.bind(null, slug)} className="flex flex-col gap-1">
                <SubmitButton variant={suggested > 0 ? "secondary" : "primary"}>{s.askAi}</SubmitButton>
              </ActionForm>
            ) : null}
            {/* Suggestions kept from before AI was switched off are still the owner's to accept: then nothing says it is off. */}
            {(ai || suggested === 0) && <p className="text-caption text-muted">{ai ? s.aiHelp : s.noAi}</p>}
          </div>
          <ul className="flex flex-col gap-3">
            {groups.slice(0, SHOWN).map((g) => {
              const rule = ruleWordsOf(plainWords(g.words));
              const ids = rule ? [] : g.lines.map((l) => l.id);
              return (
                <li key={g.words}>
                  <Card compact>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex min-w-0 flex-col gap-1">
                        <h2 className="text-body-strong text-ink [overflow-wrap:anywhere]">{g.payee}</h2>
                        <p className="text-sm text-ink-2 tabular-nums">
                          {countWords(g.lines.length, s.payments)} · {money(g.totalMinor)} · {formatStoreDay(g.lines[0].day, locale)}
                        </p>
                        <p className="text-caption text-muted [overflow-wrap:anywhere]">{rule ? fillWords(s.remembered, { words: rule }) : s.noWords}</p>
                      </div>
                      <ActionForm action={sortGroupAction.bind(null, slug, g.words, ids)} className="flex flex-wrap items-center gap-2">
                        {g.guess && <Chip signal="insight">{s.suggested}: {sortName(g.guess, w)}</Chip>}
                        <CategorySelect value={g.guess} words={w} blank={s.choose} label={s.sortAs} />
                        <SubmitButton variant={g.guess ? "primary" : "secondary"}>{s.sort}</SubmitButton>
                      </ActionForm>
                    </div>
                    {g.sameAs && (
                      <ActionForm action={tieAction.bind(null, slug, g.lines[0].id, g.sameAs.id)} className="mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-3">
                        <span className="text-sm text-ink-2">{fillWords(s.sameAs, { day: formatStoreDay(g.sameAs.day, locale), payee: g.sameAs.payee })}</span>
                        <SubmitButton variant="secondary">{s.sameAsButton}</SubmitButton>
                      </ActionForm>
                    )}
                    {g.lines.length > 1 && (
                      <details className="mt-3 text-sm">
                        <summary className="cursor-pointer text-muted">{s.showLines}</summary>
                        <ul className="mt-2 flex flex-col gap-1">
                          {g.lines.slice(0, 24).map((l) => (
                            <li key={l.id} className="flex justify-between gap-4 tabular-nums">
                              <span className="text-ink-2">{formatStoreDay(l.day, locale)}</span>
                              <span className="truncate text-muted">{l.text}</span>
                              <span>{money(-l.amountMinor)}</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
          {groups.length > SHOWN && <p className="text-sm text-muted">{countWords(groups.length - SHOWN, s.more)}</p>}
          <details id="upload" className="rounded-card bg-card p-5 dark:border dark:border-line">
            <summary className="cursor-pointer text-body-strong text-ink">{u.another}</summary>
            <div className="mt-4">{upload}</div>
          </details>
        </>
      )}
    </div>
  );
}
