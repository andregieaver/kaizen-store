import { ActionForm, SubmitButton, type FormState } from "@/components/admin/action-form";
import { TvLookPicker } from "@/components/admin/analytics/tv-look-picker";
import { ButtonLink, Card, EmptyState, Field, List, ListRow, RowActions, RowLead, TextInput } from "@/components/admin/ui";
import { adminDate, type ZoneOf } from "@/lib/admin-date";
import { fillWords } from "@/lib/admin-fill";
import type { AdminLang } from "@/lib/admin-lang";
import type { TvBoardMessages } from "@/lib/admin-messages/tv-board.en";
import { TV_LANGS, TV_NAME_MAX, type TvLang } from "@/lib/tv-board";
import type { ScreenRow } from "@/server/tv-screens";

/**
 * A TV board page's cards (D1014, D1017): Connect a TV, Your TVs and the one being changed. A store's page and the platform's draw the same
 * cards with their own action (one server function, its forms told apart by a hidden `intent`) and their own time zone.
 */
export function TvScreens({
  t,
  lang,
  zone,
  action,
  canChange,
  screens,
  editingId,
  privacy,
}: {
  t: TvBoardMessages;
  lang: AdminLang;
  /** Whose clock "seen at" is read on: the store's, or Oslo's for the platform. */
  zone: ZoneOf;
  action: (state: FormState, form: FormData) => Promise<FormState>;
  canChange: boolean;
  screens: ScreenRow[];
  editingId: string | string[] | undefined;
  /** What anyone who can see the TV sees, under the Connect button. */
  privacy: string;
}) {
  const editing = screens.find((s) => s.id === editingId) ?? null;
  const defaultLang: TvLang = lang === "nb" ? "nb" : "en";

  const languages = (name: string, chosen: TvLang, idPrefix: string) => (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium">{t.language}</legend>
      <div className="flex flex-wrap gap-4">
        {TV_LANGS.map((one) => (
          <label key={one} htmlFor={`${idPrefix}-${one}`} className="flex min-h-8 items-center gap-2 text-sm">
            <input id={`${idPrefix}-${one}`} type="radio" name={name} value={one} defaultChecked={one === chosen} />
            {t.languages[one]}
          </label>
        ))}
      </div>
    </fieldset>
  );

  return (
    <>
      {canChange && (
        <Card title={t.connectTitle}>
          <ActionForm action={action} className="flex flex-col gap-5">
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
              <p className="max-w-xl text-xs text-muted">{privacy}</p>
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
                      ? fillWords(t.seen, { look: t.looks[screen.theme].name, time: adminDate(zone, screen.lastSeenAt, "dayTime", lang) })
                      : fillWords(t.notSeen, { look: t.looks[screen.theme].name })
                  }
                />
                {canChange && (
                  <RowActions>
                    <ButtonLink kind="quiet" size="dense" href={`?tv=${screen.id}#tv-form`}>
                      {t.change}
                    </ButtonLink>
                    <ActionForm action={action}>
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
            <ActionForm key={editing.id} action={action} className="flex flex-col gap-5">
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
    </>
  );
}
