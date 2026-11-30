import { appPathsAction, connectOwnAppAction, linkOwnAppAction, ownAppShownAction, removeOwnAppAction } from "@/app/admin/(gated)/[store]/settings/api/own-app-actions";
import { adminDate } from "@/lib/admin-date";
import type { AdminLang } from "@/lib/admin-lang";
import { OWN_APP_WORDS } from "@/lib/admin-words/own-app";
import { marketUrl } from "@/lib/paths";
import type { Store } from "@/server/stores";
import { storeAppsOf } from "@/server/store-apps";

import { SubmitButton } from "./action-form";
import { OwnAppConnect } from "./own-app-connect";
import { QuietActionForm } from "./quiet-action-form";

const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

/**
 * Under a plan's product, for an owner (D922): the store's own app the plan gives access in. Homer sees one thing to do: connect the app
 * (or, when the store has one, give access in it), and once linked, the app and whether its events arrive. Lisa finds the app's paths on
 * the store's domain, its other plans and *Remove* one step away. Under any other product (D923) it shows only where the store has an app:
 * whether the app is told when the product is bought, and the one button to tell it; an app is connected under a plan.
 */
export async function OwnAppCard({ store, productId, lang, plan = true }: { store: Store; productId: string; lang: AdminLang; plan?: boolean }) {
  const words = OWN_APP_WORDS[lang];
  const w = plan ? words : { ...words, ...words.product };
  const apps = await storeAppsOf(store.id);
  if (!plan && apps.length === 0) return null;
  const linked = apps.filter((app) => app.products.some((p) => p.id === productId));
  const others = apps.filter((app) => !linked.includes(app));
  const main = store.markets[0] ?? store.allMarkets[0];
  const handoffUrl = main ? marketUrl(store.slug, main.slug, "/from-app") : "";
  const when = (iso: string) => adminDate(store, iso, "dayTime", lang);

  return (
    <section aria-labelledby="own-app-heading" className="flex flex-col gap-3 rounded-lg border border-line bg-card p-4">
      <h2 id="own-app-heading" className="text-title text-ink">
        {w.title}
      </h2>
      {linked.length === 0 && <p className="text-sm text-muted">{w.lead}</p>}

      {linked.map((app) => (
        <div key={app.id} className="flex flex-col gap-2">
          <p>
            {fill(w.linked, { app: app.name })}{" "}
            <a href={app.appUrl} className="underline underline-offset-2">
              {app.appUrl.replace(/^https:\/\//, "")}
            </a>
          </p>
          <p className="text-sm text-muted">
            {w.events}:{" "}
            {app.events?.failingSince
              ? fill(w.eventsFailing, { when: when(app.events.failingSince) })
              : app.events?.lastAt
                ? fill(w.eventsOk, { when: when(app.events.lastAt) })
                : w.eventsNone}
          </p>
          <details>
            <summary className="cursor-pointer text-sm">{w.customise}</summary>
            <div className="mt-3 flex flex-col gap-4">
              <dl className="flex flex-col gap-1 text-sm">
                <dt className="font-medium">{w.appId}</dt>
                <dd>
                  <code className="select-all break-all">{app.id}</code>
                </dd>
                <dt className="mt-2 font-medium">{w.handoff}</dt>
                <dd>
                  <code className="select-all break-all">{handoffUrl}</code>
                  <span className="mt-1 block text-muted">{w.handoffHint}</span>
                </dd>
              </dl>
              <QuietActionForm action={appPathsAction.bind(null, store.slug, app.id)} className="flex flex-col gap-1">
                <label htmlFor={`paths-${app.id}`} className="text-sm font-medium">
                  {w.paths}
                </label>
                <textarea
                  id={`paths-${app.id}`}
                  name="appPaths"
                  rows={3}
                  defaultValue={app.appPaths.join("\n")}
                  aria-describedby={`paths-${app.id}-hint`}
                  className="w-full rounded-md border border-line bg-card px-3 py-2 text-sm"
                />
                <span id={`paths-${app.id}-hint`} className="text-sm text-muted">
                  {w.pathsHint}
                </span>
                <div className="mt-1">
                  <SubmitButton variant="secondary">{w.savePaths}</SubmitButton>
                </div>
              </QuietActionForm>
              <div className="flex flex-wrap gap-3">
                <QuietActionForm action={linkOwnAppAction.bind(null, store.slug, productId, app.id, false)}>
                  <SubmitButton variant="secondary">{fill(w.unlink, { app: app.name })}</SubmitButton>
                </QuietActionForm>
                <QuietActionForm action={removeOwnAppAction.bind(null, store.slug, app.id)}>
                  <SubmitButton variant="secondary">{w.remove}</SubmitButton>
                </QuietActionForm>
              </div>
              <p className="text-sm text-muted">{w.removeHint}</p>
            </div>
          </details>
        </div>
      ))}

      {linked.length === 0 &&
        (others.length > 0 || !plan ? (
          <div className="flex flex-wrap gap-3">
            {others.map((app) => (
              <QuietActionForm key={app.id} action={linkOwnAppAction.bind(null, store.slug, productId, app.id, true)}>
                <SubmitButton>{fill(w.linkTo, { app: app.name })}</SubmitButton>
              </QuietActionForm>
            ))}
          </div>
        ) : (
          <OwnAppConnect
            action={connectOwnAppAction.bind(null, store.slug, productId)}
            done={ownAppShownAction.bind(null, store.slug)}
            handoffUrl={handoffUrl}
            words={{
              name: w.name,
              appUrl: w.appUrl,
              appUrlHint: w.appUrlHint,
              eventsUrl: w.eventsUrl,
              eventsUrlHint: w.eventsUrlHint,
              connect: w.connect,
              customise: w.customise,
              paths: w.paths,
              pathsHint: w.pathsHint,
              shownOnce: w.shownOnce,
              secret: w.secret,
              secretHint: w.secretHint,
              token: w.token,
              tokenHint: w.tokenHint,
              appId: w.appId,
              handoff: w.handoff,
              handoffHint: w.handoffHint,
              done: w.done,
            }}
          />
        ))}
    </section>
  );
}
