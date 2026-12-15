import type { Metadata } from "next";

import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { TvLookPicker } from "@/components/admin/analytics/tv-look-picker";
import { requireFeature } from "@/components/admin/feature-off";
import { ButtonLink, Card, EmptyState, Field, List, ListRow, PageHeader, RowActions, RowLead, TextInput } from "@/components/admin/ui";
import { fillWords } from "@/lib/admin-fill";
import { adminDate } from "@/lib/admin-date";
import { TV_LANGS, TV_NAME_MAX, type TvLang } from "@/lib/tv-board";
import { TV_BOARD_WORDS } from "@/lib/admin-words/tv-board";
import { analyticsContext } from "@/server/analytics-context";
import { memberCan } from "@/server/permissions";
import { listScreens } from "@/server/tv-screens";

import { tvScreenAction } from "./actions";

export const metadata: Metadata = { title: "TV board" };

/**
 * Analytics → TV board (D1014): the store's TVs. Homer types the code a TV shows and picks a look; the TV shows the board in seconds. Lisa
 * names each TV and sets its language under Customise, and changes a connected one's look. Anyone who may read analytics opens the board in
 * this browser with Open the board here (`/tv?store=`); connecting, changing and disconnecting a TV need `analytics:write`.
 */
export default async function AnalyticsTvPage({ params, searchParams }: PageProps<"/admin/[store]/analytics/tv">) {
  const query = await searchParams;
  const ctx = await analyticsContext((await params).store, query);
  const shopOff = requireFeature(ctx, "shop");
  if (shopOff) return shopOff;
  const t = TV_BOARD_WORDS[ctx.lang];
  const canChange = memberCan(ctx, "analytics:write");
  const screens = await listScreens(ctx.store.id);
  const editing = screens.find((s) => s.id === query.tv) ?? null;
  const defaultLang: TvLang = ctx.lang === "nb" ? "nb" : "en";
  const slug = ctx.store.slug;

  const languages = (name: string, chosen: TvLang, idPrefix: string) => (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium">{t.language}</legend>
      <div className="flex flex-wrap gap-4">
        {TV_LANGS.map((lang) => (
          <label key={lang} htmlFor={`${idPrefix}-${lang}`} className="flex min-h-8 items-center gap-2 text-sm">
            <input id={`${idPrefix}-${lang}`} type="radio" name={name} value={lang} defaultChecked={lang === chosen} />
            {t.languages[lang]}
          </label>
        ))}
      </div>
    </fieldset>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: `${ctx.base}/analytics/live`, label: t.back }}
        title={t.title}
        description={<><span className="sm:hidden">{t.phone.lead}</span><span className="max-sm:hidden">{t.description}</span></>}
        actions={
          <ButtonLink href={`/tv?store=${encodeURIComponent(slug)}`} prefetch={false} target="_blank" rel="noopener">
            {t.openHere}
          </ButtonLink>
        }
      />

      {canChange && (
        <Card title={t.connectTitle}>
          <ActionForm action={tvScreenAction.bind(null, slug)} className="flex flex-col gap-5">
            <input type="hidden" name="intent" value="connect" />
            <p className="max-w-2xl text-sm text-muted">{t.connectLead}</p>
            <Field label={t.code} required>
              {(control) => (
                <TextInput
                  {...control}
                  name="code"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={9}
                  placeholder="K7F 29Q"
                  className="w-48 font-mono text-lg tracking-[0.2em] uppercase"
                />
              )}
            </Field>
            <TvLookPicker name="theme" legend={t.look} chosen="ink" looks={t.looks} idPrefix="tv-new" />
            <details className="group flex flex-col gap-4">
              <summary className="cursor-pointer text-sm text-muted">{t.customise}</summary>
              <div className="mt-4 flex flex-col gap-4">
                <Field label={t.name} hint={t.nameHelp}>
                  {(control) => <TextInput {...control} name="name" maxLength={TV_NAME_MAX} className="max-w-sm" />}
                </Field>
                {languages("lang", defaultLang, "tv-new-lang")}
              </div>
            </details>
            <div className="flex flex-wrap items-center gap-4">
              <SubmitButton>{t.connect}</SubmitButton>
              <p className="max-w-xl text-xs text-muted">{t.privacy}</p>
            </div>
          </ActionForm>
        </Card>
      )}

      <Card title={t.yours}>
        {screens.length === 0 ? (
          <EmptyState compact title={t.none} />
        ) : (
          <List label={t.yours}>
            {screens.map((screen) => (
              <ListRow key={screen.id}>
                <RowLead
                  title={screen.name}
                  sub={
                    screen.lastSeenAt
                      ? fillWords(t.seen, { look: t.looks[screen.theme].name, time: adminDate(ctx.store, screen.lastSeenAt, "dayTime", ctx.lang) })
                      : fillWords(t.notSeen, { look: t.looks[screen.theme].name })
                  }
                />
                {canChange && (
                  <RowActions>
                    <ButtonLink kind="quiet" size="dense" href={`?tv=${screen.id}#tv-form`}>
                      {t.change}
                    </ButtonLink>
                    <ActionForm action={tvScreenAction.bind(null, slug)}>
                      <input type="hidden" name="intent" value="disconnect" />
                      <input type="hidden" name="id" value={screen.id} />
                      <SubmitButton variant="secondary">{t.disconnect}</SubmitButton>
                    </ActionForm>
                  </RowActions>
                )}
              </ListRow>
            ))}
          </List>
        )}
      </Card>

      {canChange && editing && (
        <div id="tv-form">
          <Card title={editing.name}>
            <ActionForm key={editing.id} action={tvScreenAction.bind(null, slug)} className="flex flex-col gap-5">
              <input type="hidden" name="intent" value="change" />
              <input type="hidden" name="id" value={editing.id} />
              <TvLookPicker name="theme" legend={t.look} chosen={editing.theme} looks={t.looks} idPrefix={`tv-${editing.id}`} />
              <Field label={t.name} hint={t.nameHelp}>
                {(control) => <TextInput {...control} name="name" maxLength={TV_NAME_MAX} defaultValue={editing.name} className="max-w-sm" />}
              </Field>
              {languages("lang", editing.lang, `tv-${editing.id}-lang`)}
              <div>
                <SubmitButton>{t.save}</SubmitButton>
              </div>
            </ActionForm>
          </Card>
        </div>
      )}
    </div>
  );
}
