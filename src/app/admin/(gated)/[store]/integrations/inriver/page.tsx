import type { Metadata } from "next";

import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { RefreshWhile } from "@/components/admin/refresh-while";
import { IntegrationMark } from "@/components/admin/integration-mark";
import { AdminLink, Field, List, ListRow, PageHeader, RowActions, RowLead, RowText, Select, TextInput } from "@/components/admin/ui";
import { countWords, fillWords } from "@/lib/admin-fill";
import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import type { InriverMessages } from "@/lib/admin-messages/inriver.en";
import { INRIVER_WORDS } from "@/lib/admin-words/inriver";
import { targetChoices, targetId, type SourceField } from "@/lib/field-mapping";
import type { ProductCsvContext } from "@/lib/product-csv";
import { targetIdWords, targetWords } from "@/lib/inriver-words";
import { getInriverConnection, listInriverChannels, proposeInriverMapping, type InriverChannel, type ProposalResult } from "@/server/inriver";
import { copyFingerprint } from "@/lib/inriver-copy";
import { inriverCopy, inriverGone } from "@/server/inriver-copy";
import { memberCan, requirePermission } from "@/server/permissions";
import { csvContextFor } from "@/server/product-data";
import { getEditorContext } from "@/server/products";

import { advanceCopyAction, archiveGoneAction, chooseChannelAction, saveChoicesAction, connectInriverAction, disconnectInriverAction, saveMappingAction, startCopyAction } from "./actions";

export const metadata: Metadata = { title: "inRiver" };

const card = "rounded-lg border border-line bg-card p-5";

/** A source field's name for people: its label in the admin's language where inRiver has one, else any, else its id. */
function labelOf(field: SourceField | undefined, id: string, lang: string): string {
  if (!field) return id;
  if (typeof field.label === "string") return field.label || id;
  return field.label[lang] ?? field.label.en ?? Object.values(field.label)[0] ?? id;
}

/** A failure's key in words, or the key itself where the catalogue has none. */
const failureWords = (w: InriverMessages, key: string): string => w.failures[key as keyof InriverMessages["failures"]] ?? key;

/**
 * inRiver (D925 step 3, `docs/pim-inriver.md` 4): Homer pastes one key, picks his webshop channel if inRiver has several, sees how his
 * products will be read and presses Looks right. Lisa finds every field, who keeps it up to date, the channel, the key and Disconnect under
 * Customise. Owners act; other members with the settings see. Nothing here writes a product.
 */
export default async function InriverPage({ params }: PageProps<"/admin/[store]/integrations/inriver">) {
  const { store: slug } = await params;
  const current = await requirePermission(slug, "settings:read");
  const { store } = current;
  const lang = adminLangOf(current.account.adminLocale);
  const w = INRIVER_WORDS[lang];
  const owner = memberCan(current, "owner");
  const when = (iso: string) => new Date(iso).toLocaleString(ADMIN_LANG_FACTS[lang].locale, { dateStyle: "medium", timeStyle: "short", timeZone: store.timeZone });

  let connection = await getInriverConnection(store.id);
  const copy = connection ? await inriverCopy(store.id) : null;
  const copying = copy?.status === "reading";
  const gone = copy ? await inriverGone(store.id) : 0;
  let channels: InriverChannel[] = [];
  let read: ProposalResult | null = null;
  let ctx: ProductCsvContext | null = null;
  let problem: string | null = null;
  const needChannel = connection !== null && connection.state === "setup" && connection.channelId === null;
  // While products are on their way the page refreshes every few seconds: it shows the copy only, and reads nothing from inRiver.
  if (connection && connection.state !== "paused" && !copying) {
    if (needChannel || owner) {
      const listed = await listInriverChannels(store.id);
      if (listed.ok) channels = listed.value;
      else problem = listed.failure.key;
    }
    if (!problem && (!needChannel || channels.length === 0)) {
      ctx = await csvContextFor(store, await getEditorContext(store));
      const proposed = await proposeInriverMapping(store.id, ctx, {}, current.account.id);
      if (proposed.ok) read = proposed.value;
      else problem = proposed.failure.key;
    }
    // A refused key pauses the connection while it is read: show it as it is now.
    if (problem) connection = await getInriverConnection(store.id);
  }
  const fields = new Map((read?.sample.fields ?? []).map((f) => [f.id, f]));
  const fieldName = (id: string) => labelOf(fields.get(id), id, lang);
  const sourceOf = (source: string | readonly string[]) => (typeof source === "string" ? [source] : source).map(fieldName).join(" + ");

  const keyForm = (label: string, withHost: boolean) => (
    <ActionForm action={connectInriverAction.bind(null, store.slug)} className="flex flex-col gap-4">
      <Field label={w.keyLabel} hint={w.keyHint} required>
        {(control) => <TextInput name="key" type="password" autoComplete="off" spellCheck={false} full {...control} />}
      </Field>
      {withHost && (
        <details>
          <summary className="cursor-pointer text-sm text-ink-2">{w.customise}</summary>
          <div className="mt-3">
            <Field label={w.hostLabel} hint={w.hostHint}>
              {(control) => <TextInput name="host" placeholder={w.hostExample} spellCheck={false} full {...control} />}
            </Field>
          </div>
        </details>
      )}
      <div>
        <SubmitButton>{label}</SubmitButton>
      </div>
    </ActionForm>
  );

  const channelList = (variant: "primary" | "secondary") => (
    <List>
      {channels.map((c) => (
        <ListRow key={c.id}>
          <RowLead title={c.name} />
          {owner && (
            <RowActions>
              <ActionForm action={chooseChannelAction.bind(null, store.slug, c.id)}>
                <SubmitButton variant={c.id === connection?.channelId ? "secondary" : variant}>{w.useChannel}</SubmitButton>
              </ActionForm>
            </RowActions>
          )}
        </ListRow>
      ))}
    </List>
  );

  const mapping = read?.mapping ?? null;
  // Every place a field may go on Lisa's *Every field*: the closed list (a new field is made from the page of fields), and a price per market.
  const places = ctx ? [...targetChoices(ctx).filter((id) => id !== "new_field"), ...ctx.markets.map((m) => `price:${m.code}`)] : [];
  const placeWords = (id: string) => (id.startsWith("price:") ? fillWords(w.priceTarget, { market: id.slice(6) }) : targetIdWords(w, id));
  const shown = mapping?.rows.filter((r) => r.target.kind !== "none") ?? [];
  const left = read?.proposal?.left ?? [];
  const prices = read?.proposal?.prices ?? [];
  const languages = read?.sample.sourceLocales ?? [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start gap-3">
        <IntegrationMark id="inriver" />
        <PageHeader
          back={{ href: `/admin/${store.slug}/integrations`, label: w.back }}
          title={w.name}
          description={connection ? fillWords(w.connectedTo, { hint: connection.keyHint }) : w.summary}
        />
      </div>

      {!connection &&
        (owner ? (
          <section aria-labelledby="inriver-connect" className={card}>
            <h2 id="inriver-connect" className="mb-1 text-title text-ink">
              {w.connectTitle}
            </h2>
            <p className="mb-3 text-sm text-muted">{w.connectLead}</p>
            <ol className="mb-4 flex list-decimal flex-col gap-1 pl-5 text-sm">
              {w.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {keyForm(w.connect, true)}
          </section>
        ) : (
          <p className="text-sm">{w.ownerOnly}</p>
        ))}

      {connection?.state === "paused" && (
        <section aria-labelledby="inriver-paused" className={card}>
          <p id="inriver-paused" role="alert" className="mb-4 rounded-md bg-warning-soft px-4 py-3 text-sm text-warning-text">
            {fillWords(w.paused, { problem: failureWords(w, connection.problem ?? "http_401") })}
          </p>
          {owner ? keyForm(w.replaceKey, false) : <p className="text-sm">{w.ownerOnly}</p>}
        </section>
      )}

      {connection && connection.state !== "paused" && problem && (
        <p role="alert" className="rounded-md bg-warning-soft px-4 py-3 text-sm text-warning-text">
          {fillWords(w.cannotRead, { problem: failureWords(w, problem) })}
        </p>
      )}

      {needChannel && channels.length > 0 && (
        <section aria-labelledby="inriver-channel" className={card}>
          <h2 id="inriver-channel" className="mb-1 text-title text-ink">
            {w.channelTitle}
          </h2>
          <p className="mb-4 text-sm text-muted">{w.channelLead}</p>
          {channelList("primary")}
        </section>
      )}

      {read && mapping && connection && (
        <section aria-labelledby="inriver-read" className={card}>
          <h2 id="inriver-read" className="mb-1 text-title text-ink">
            {connection.channelId ? fillWords(w.foundChannel, { name: connection.channelName }) : w.foundAll}
          </h2>
          <p className="mb-4 text-sm text-muted">
            {read.sample.countIsAtLeast ? fillWords(w.productsAtLeast, { n: read.sample.productCount }) : countWords(read.sample.productCount, w.products)}
            {languages.length > 0 && ` ${fillWords(w.languages, { languages: languages.join(", ") })}`}
          </p>
          <h3 className="mb-1 text-sm font-medium text-ink">{w.readTitle}</h3>
          <p className="mb-3 text-sm text-muted">{w.readLead}</p>
          <List>
            {shown.map((row) => (
              <ListRow key={`${sourceOf(row.source)}-${targetId(row.target)}`}>
                <RowLead title={sourceOf(row.source)} />
                <RowText>
                  {targetWords(w, row.target)} <span aria-hidden>✓</span>
                  {row.placedBy === "model" && <span className="ml-2 text-xs text-muted">{w.byModel}</span>}
                </RowText>
              </ListRow>
            ))}
            {mapping.pictures !== "off" && read.sample.products.some((p) => (p.pictures?.length ?? 0) > 0) && (
              <ListRow>
                <RowLead title={w.fromInriver} />
                <RowText>
                  {w.pictures} <span aria-hidden>✓</span>
                </RowText>
              </ListRow>
            )}
            {mapping.categories !== "off" && connection.channelId && (
              <ListRow>
                <RowLead title={w.channelCategories} />
                <RowText>
                  {w.targets.categories} <span aria-hidden>✓</span>
                </RowText>
              </ListRow>
            )}
            {prices.map((id) => (
              <ListRow key={id}>
                <RowLead title={fieldName(id)} />
                <RowText>{w.pricesKept}</RowText>
              </ListRow>
            ))}
          </List>
          {left.length > 0 && (
            <div className="mt-4 text-sm">
              <p className="font-medium text-ink">{countWords(left.length, w.noPlace)}</p>
              <p className="text-muted">
                {left.map(fieldName).join(", ")}. {w.noPlaceLead}
              </p>
            </div>
          )}
          {read.problems.length > 0 && (
            <div role="alert" className="mt-4 rounded-md bg-warning-soft px-4 py-3 text-sm text-warning-text">
              <p>{w.saveProblems.mapping_problems}</p>
              <ul className="list-disc pl-5">
                {read.problems.map((p) => (
                  <li key={`${p.code}-${p.field ?? ""}-${p.target ?? ""}`}>{w.mappingProblems[p.code as keyof InriverMessages["mappingProblems"]] ?? p.code}</li>
                ))}
              </ul>
            </div>
          )}
          {connection.state === "setup" && owner && read.problems.length === 0 && (
            <ActionForm action={saveMappingAction.bind(null, store.slug)} className="mt-5">
              <input type="hidden" name="mapping" value={JSON.stringify(mapping)} />
              <SubmitButton>{w.fine}</SubmitButton>
            </ActionForm>
          )}
          {connection.state === "mapped" && (
            <p role="status" className="mt-5 text-sm font-medium text-positive-text">
              {w.saved}
            </p>
          )}
        </section>
      )}

      {connection?.state === "mapped" && (
        <section aria-labelledby="inriver-bring" className={card}>
          <h2 id="inriver-bring" className="mb-1 text-title text-ink">
            {w.bringTitle}
          </h2>
          {copying && copy ? (
            <>
              <p role="status" className="text-sm">
                {copy.kind === "archive" ? w.archiving : fillWords(copy.kind === "sync" ? w.checking : w.bringing, { done: Math.min(copy.offset, copy.ids.length), total: copy.ids.length })}
              </p>
              {copy.waiting && copy.waiting in w.waiting && <p className="mt-1 text-sm text-muted">{w.waiting[copy.waiting as keyof InriverMessages["waiting"]]}</p>}
              {owner && <RefreshWhile seconds={3} status={advanceCopyAction.bind(null, store.slug)} drawn={copyFingerprint(copy) ?? undefined} />}
            </>
          ) : (
            <>
              {copy?.status === "done" ? (
                <div className="mb-4 flex flex-col gap-1 text-sm">
                  <p role="status" className="font-medium text-ink">
                    {copy.kind === "archive" ? countWords(copy.counts.updated, w.archived) : fillWords(w.brought, { created: copy.counts.created, updated: copy.counts.updated })}
                  </p>
                  {copy.counts.skipped > 0 && <p className="text-muted">{countWords(copy.counts.skipped, w.broughtSkipped)}</p>}
                  {copy.counts.failed > 0 && <p className="text-muted">{countWords(copy.counts.failed, w.broughtFailed)}</p>}
                  {copy.problemCount > 0 && <p className="text-muted">{countWords(copy.problemCount, w.broughtProblems)}</p>}
                  {gone > 0 && (
                    <div className="my-2 flex flex-col items-start gap-2">
                      <p className="text-ink">{countWords(gone, w.gone)}</p>
                      {owner && (
                        <ActionForm action={archiveGoneAction.bind(null, store.slug)} className="flex flex-col items-start gap-1">
                          <SubmitButton variant="secondary">{w.archive}</SubmitButton>
                          <span className="text-xs text-muted">{w.archiveLead}</span>
                        </ActionForm>
                      )}
                    </div>
                  )}
                  {copy.finishedAt && <p className="text-muted">{fillWords(w.keptInStep, { when: when(copy.finishedAt) })}</p>}
                  <p className="flex flex-wrap gap-4">
                    <AdminLink href={`/admin/${store.slug}/products`} className="underline">
                      {w.seeProducts}
                    </AdminLink>
                    {copy.jobs.length > 0 && (
                      <AdminLink href={`/admin/${store.slug}/products/import/${copy.jobs[copy.jobs.length - 1].jobId}`} className="underline">
                        {w.seeReport}
                      </AdminLink>
                    )}
                  </p>
                </div>
              ) : (
                <p className="mb-4 text-sm text-muted">{w.bringLead}</p>
              )}
              {owner && (
                <ActionForm action={startCopyAction.bind(null, store.slug)}>
                  <SubmitButton variant={copy?.status === "done" ? "secondary" : "primary"}>{copy?.status === "done" ? w.bringAgain : w.bring}</SubmitButton>
                </ActionForm>
              )}
            </>
          )}
        </section>
      )}

      {connection && owner && (
        <details className={card}>
          <summary className="cursor-pointer text-title text-ink">{w.customise}</summary>
          <div className="mt-4 flex flex-col gap-6">
            {mapping && read && ctx && (
              <section aria-labelledby="inriver-every-field">
                <h3 id="inriver-every-field" className="mb-1 text-sm font-medium text-ink">
                  {w.everyField}
                </h3>
                <p className="mb-3 text-sm text-muted">{w.everyFieldLead}</p>
                <ActionForm action={saveChoicesAction.bind(null, store.slug)} className="flex flex-col gap-4">
                  <List>
                    {read.sample.fields.map((field) => {
                      const row = mapping.rows.find((r) => r.source === field.id);
                      return (
                        <ListRow key={field.id}>
                          <RowLead title={fieldName(field.id)} sub={field.id} />
                          <RowActions>
                            <Select name={`target:${field.id}`} defaultValue={row ? targetId(row.target) : "none"} aria-label={`${fieldName(field.id)}: ${w.inStore}`} dense>
                              {places.map((id) => (
                                <option key={id} value={id}>
                                  {placeWords(id)}
                                </option>
                              ))}
                            </Select>
                            <Select name={`owner:${field.id}`} defaultValue={row?.owner ?? "source"} aria-label={`${fieldName(field.id)}: ${w.owner}`} dense>
                              <option value="source">{w.owners.source}</option>
                              <option value="store">{w.owners.store}</option>
                            </Select>
                          </RowActions>
                        </ListRow>
                      );
                    })}
                    {(["pictures", "categories"] as const).map((part) => (
                      <ListRow key={part}>
                        <RowLead title={targetIdWords(w, part)} />
                        <RowActions>
                          <Select name={part} defaultValue={mapping[part]} aria-label={`${targetIdWords(w, part)}: ${w.owner}`} dense>
                            <option value="source">{w.owners.source}</option>
                            <option value="store">{w.owners.store}</option>
                            <option value="off">{w.notRead}</option>
                          </Select>
                        </RowActions>
                      </ListRow>
                    ))}
                  </List>
                  <div>
                    <SubmitButton variant="secondary">{w.saveFields}</SubmitButton>
                  </div>
                </ActionForm>
              </section>
            )}
            {channels.length > 0 && !needChannel && (
              <section aria-labelledby="inriver-channels">
                <h3 id="inriver-channels" className="mb-2 text-sm font-medium text-ink">
                  {w.channel}
                </h3>
                {channelList("secondary")}
              </section>
            )}
            <section aria-labelledby="inriver-key">
              <h3 id="inriver-key" className="mb-2 text-sm font-medium text-ink">
                {w.replaceKey}
              </h3>
              {keyForm(w.replaceKey, true)}
            </section>
            <section aria-labelledby="inriver-disconnect">
              <h3 id="inriver-disconnect" className="mb-1 text-sm font-medium text-ink">
                {w.disconnect}
              </h3>
              <p className="mb-3 text-sm text-muted">{w.disconnectLead}</p>
              <ActionForm action={disconnectInriverAction.bind(null, store.slug)}>
                <SubmitButton variant="secondary">{w.disconnect}</SubmitButton>
              </ActionForm>
            </section>
          </div>
        </details>
      )}
    </div>
  );
}
