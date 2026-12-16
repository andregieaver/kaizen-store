import { ActionForm, SubmitButton, type FormState } from "@/components/admin/action-form";
import { TvLookPicker } from "@/components/admin/analytics/tv-look-picker";
import { ButtonLink, Card, EmptyState, Field, List, ListRow, RowActions, RowLead, TextInput } from "@/components/admin/ui";
import { buttonClass } from "@/components/admin/ui/button";
import { CopyLinkButton } from "@/components/copy-link-button";
import { adminDate, type ZoneOf } from "@/lib/admin-date";
import { fillWords } from "@/lib/admin-fill";
import type { AdminLang } from "@/lib/admin-lang";
import type { TvBoardMessages } from "@/lib/admin-messages/tv-board.en";
import { tvLinkHref, TV_LANGS, TV_NAME_MAX, type TvLang } from "@/lib/tv-board";
import type { ScreenRow } from "@/server/tv-screens";

/**
 * A TV board page's cards (D1014, D1017): Connect a TV, Your TVs, Show it on any screen (a link, D1020) and the one being changed. A store's
 * page and the platform's draw the same cards with their own action (one server function, its forms told apart by a hidden `intent`) and
 * their own time zone. A link's address is shown only to those who may change the TVs: it hands out the board.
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
  origin,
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
  /** Where the TV page is (`siteUrl()`), for a link's address. */
  origin: string;
}) {
  const editing = screens.find((s) => s.id === editingId) ?? null;
  const tvs = screens.filter((s) => s.link === null);
  const links = screens.filter((s) => s.link !== null);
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

  const seen = (screen: ScreenRow) =>
    screen.lastSeenAt
      ? fillWords(t.seen, { look: t.looks[screen.theme].name, time: adminDate(zone, screen.lastSeenAt, "dayTime", lang) })
      : fillWords(t.notSeen, { look: t.looks[screen.theme].name });

  const letGo = (screen: ScreenRow, label: string) => (
    <ActionForm action={action}>
      <input type="hidden" name="intent" value="disconnect" />
      <input type="hidden" name="id" value={screen.id} />
      <SubmitButton variant="secondary">{label}</SubmitButton>
    </ActionForm>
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
        {tvs.length === 0 ? (
          <EmptyState compact title={t.none} />
        ) : (
          <List label={t.yours}>
            {tvs.map((screen) => (
              <ListRow key={screen.id}>
                <RowLead title={screen.name} sub={seen(screen)} />
                {canChange && (
                  <RowActions>
                    <ButtonLink kind="quiet" size="dense" href={`?tv=${screen.id}#tv-form`}>
                      {t.change}
                    </ButtonLink>
                    {letGo(screen, t.disconnect)}
                  </RowActions>
                )}
              </ListRow>
            ))}
          </List>
        )}
      </Card>

      {(canChange || links.length > 0) && (
        <Card title={t.link.title}>
          <div className="flex flex-col gap-5">
            <p className="max-w-2xl text-sm text-muted">{t.link.lead}</p>
            {canChange && (
              <ActionForm action={action} className="flex flex-col gap-4">
                <input type="hidden" name="intent" value="link" />
                <details className="group flex flex-col gap-4">
                  <summary className="cursor-pointer text-sm text-muted">{t.customise}</summary>
                  <div className="mt-4 flex flex-col gap-4">
                    <TvLookPicker name="theme" legend={t.look} chosen="ink" looks={t.looks} idPrefix="tv-link" />
                    <Field label={t.name} hint={t.nameHelp}>
                      {(control) => <TextInput {...control} name="name" maxLength={TV_NAME_MAX} className="max-w-sm" />}
                    </Field>
                    {languages("lang", defaultLang, "tv-link-lang")}
                  </div>
                </details>
                <div>
                  <SubmitButton>{t.link.make}</SubmitButton>
                </div>
              </ActionForm>
            )}
            {links.length > 0 && (
              <List label={t.link.yours}>
                {links.map((screen) => {
                  const href = canChange && screen.link ? tvLinkHref(origin, screen.link) : null;
                  const field = `tv-link-${screen.id}`;
                  return (
                    <ListRow key={screen.id}>
                      <RowLead title={screen.name} sub={seen(screen)} />
                      {canChange && (
                        <RowActions>
                          <ButtonLink kind="quiet" size="dense" href={`?tv=${screen.id}#tv-form`}>
                            {t.change}
                          </ButtonLink>
                          {letGo(screen, t.link.turnOff)}
                        </RowActions>
                      )}
                      {href && (
                        <span className="flex basis-full flex-wrap items-center gap-2">
                          <input
                            id={field}
                            readOnly
                            value={href}
                            aria-label={fillWords(t.link.address, { name: screen.name })}
                            className="min-w-0 flex-1 basis-64 truncate rounded-panel bg-sunken px-3 py-2 font-mono text-xs text-ink"
                          />
                          <CopyLinkButton link={href} labels={{ copy: t.link.copy, copied: t.link.copied }} inputId={field} className={buttonClass("secondary", "dense")} />
                          <ButtonLink kind="quiet" size="dense" href={href} prefetch={false} target="_blank" rel="noopener">
                            {t.link.open}
                          </ButtonLink>
                        </span>
                      )}
                    </ListRow>
                  );
                })}
              </List>
            )}
          </div>
        </Card>
      )}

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
