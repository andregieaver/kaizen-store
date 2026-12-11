import type { Metadata } from "next";

import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { CategorySelect, sortName } from "@/components/admin/expenses/parts";
import { Card, Chip, EmptyState, PageHeader } from "@/components/admin/ui";
import { countWords, fillWords } from "@/lib/admin-fill";
import { ruleWordsOf } from "@/lib/expenses";
import { formatMoney } from "@/lib/money";
import { plainWords } from "@/lib/recurring-costs";
import { formatStoreDay } from "@/lib/return-time";
import { canSuggest } from "@/server/expense-suggestions";

import { storeExpenses } from "../../../store-view";
import { acceptSuggestionsAction, sortGroupAction, suggestAction, tieAction } from "../actions";

export const metadata: Metadata = { title: "To sort" };

/** Groups shown at once: the largest; the rest follow as these are sorted. */
const SHOWN = 40;

/**
 * The bank's payments not sorted yet (D953), in groups of the same words, the largest first: one choice and one press sorts a group, and a
 * rule for its words sorts the same payments later. The AI may suggest a category for each group; the owner accepts them all in one press
 * or chooses. A single payment that is an expense added by hand is tied to it, so it is counted once.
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
  const ai = groups.length > 0 ? await canSuggest(member) : false;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={s.title} description={s.description} />
      {groups.length === 0 ? (
        <EmptyState title={s.none}>{s.noneText}</EmptyState>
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
        </>
      )}
    </div>
  );
}
