import type { Metadata } from "next";
import { connection } from "next/server";

import { EmailLog } from "@/components/admin/email-log";
import { adminDate, PLATFORM_TIME_ZONE } from "@/lib/admin-date";
import { emailEventsSetup } from "@/lib/email-settings";
import { emailSettings, listEmails } from "@/server/email";
import { platformCan, requirePlatformReader } from "@/server/auth";
import { getSendingDomain, sendingDomainView } from "@/server/sending-domains";
import { pausedStores } from "@/server/sending-guard";
import { sesSettings } from "@/server/ses";
import { SendingDomainCard } from "@/components/admin/sending-domain-card";

import { platformSendingDomainAction } from "./actions";
import { Card, CARD_CLASS, EmptyState, PageHeader } from "@/components/admin/ui";
import { countWords, fillWords } from "@/lib/admin-fill";
import { EMAIL_SHOWS, emailCounts, emailsShown, emailWeek, isEmailShow } from "@/lib/email-log";
import Link from "next/link";
import { CHIP_ITEM, CHIP_STRIP } from "@/components/admin/chip-strip";
import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import { NOTIFICATIONS_WORDS } from "@/lib/admin-words/notifications";
import { PLATFORM_WORDS } from "@/lib/admin-words/platform";

export const metadata: Metadata = { title: "Emails" };

/** Every email Kaizen has sent or logged, and whether sending is set up (D26, D32). */
export default async function PlatformEmailsPage({ searchParams }: PageProps<"/admin/platform/emails">) {
  // Per request: admin pages never read the database while the site is built.
  await connection();
  const account = await requirePlatformReader();
  const lang = adminLangOf(account.adminLocale);
  const w = PLATFORM_WORDS[lang].emails;
  const [emails, settings, sending, paused] = await Promise.all([listEmails({ limit: 200 }), Promise.resolve(emailSettings()), getSendingDomain(null), pausedStores()]);
  const webhook = emailEventsSetup() === "ok";
  // Amazon SES for newsletters and flows (D872), set up or not.
  const ses = sesSettings();
  const wb = NOTIFICATIONS_WORDS[lang].sendingDomain.bulk;
  // Round 16 (D650): a sentence of what went, the setup a fold, chips for what to show, and the emails by day.
  const asked = (await searchParams).show;
  const show = isEmailShow(asked) ? asked : "all";
  const counts = emailCounts(emails);
  const drawnAt = new Date();
  const week = emailWeek(emails, drawnAt.getTime());
  const steps = (
    <div className="flex flex-col gap-2">
      <p>{w.notSetUp}</p>
      <ul className="list-disc pl-5 font-mono text-xs">
        <li>RESEND_API_KEY {w.keyNote}</li>
        <li>EMAIL_FROM {w.fromNote}</li>
        <li>RESEND_WEBHOOK_SECRET {w.secretNote}</li>
      </ul>
      <p className="text-muted">{w.region}</p>
    </div>
  );
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={w.title}
        meta={[settings ? fillWords(w.leadWeek, { sent: week.sent, failed: week.failed }) : countWords(emails.length, w.leadNotSetUp)]}
        description={settings ? undefined : w.leadNotSetUpRest}
      />
      {settings ? (
      <Card title={w.sending} className="text-sm" compact>
          <div className="flex flex-col gap-2">
            <p>
              {w.via.split("{from}")[0]}
              <strong>{settings.from}</strong>
              {w.via.split("{from}")[1]}
            </p>
            {!webhook && (
              <p className="text-muted">
                {w.noWebhook}{" "}
                <span className="font-mono text-xs">{"https://kaizenaflow.com/api/resend/webhook"}</span>
                {w.noWebhookEnd} <span className="font-mono text-xs">{"RESEND_WEBHOOK_SECRET"}</span>.
              </p>
            )}
            {ses ? (
              <>
                <p>{fillWords(wb.ses, { region: ses.region })}</p>
                {!ses.topicArn && <p className="text-muted">{fillWords(wb.noEvents, { url: "https://kaizenaflow.com/api/ses/events", name: "AWS_SES_EVENTS_TOPIC_ARN" })}</p>}
              </>
            ) : (
              <div className="flex flex-col gap-1 text-muted">
                <p>{wb.resend}</p>
                <ul className="list-disc pl-5 font-mono text-xs">
                  {["AWS_SES_ACCESS_KEY_ID", "AWS_SES_SECRET_ACCESS_KEY", "AWS_SES_CONFIGURATION_SET", "AWS_SES_EVENTS_TOPIC_ARN"].map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
      </Card>
      ) : (
        <details className={`group text-sm ${CARD_CLASS}`}>
          <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-6 py-3 [&::-webkit-details-marker]:hidden">
            <span className="text-body text-ink">{w.setUpRow}</span>
            <span className="text-sm font-medium text-ink underline underline-offset-2">{w.showSteps}</span>
          </summary>
          <div className="px-6 pb-5">{steps}</div>
        </details>
      )}
      {paused.length > 0 && (
        // The sending guard (D730): which stores' marketing email is held now, each opening its Marketing page.
        <Card title={w.paused.title} description={w.paused.lead} compact>
          <ul className="flex flex-col gap-2 text-sm">
            {paused.map((p) => (
              <li key={p.storeId ?? "kaizena"} className="flex flex-wrap justify-between gap-2">
                {p.slug ? (
                  <Link href={`/admin/${p.slug}/marketing`} className="font-medium underline underline-offset-2">
                    {p.name}
                  </Link>
                ) : (
                  <span className="font-medium">{p.name}</span>
                )}
                <span className="text-muted">
                  {p.reason === "bounces" ? w.paused.bounces : w.paused.complaints},{" "}
                  {fillWords(w.paused.since, { date: adminDate(PLATFORM_TIME_ZONE, p.pausedAt, "day", lang) })}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {settings && (
        // Kaizena Flow's own sending domain (D727), as a store's: the shared address is the platform's own until another is verified.
        <SendingDomainCard
          domain={sending && sendingDomainView(sending)}
          suggested="kaizenaflow.com"
          words={NOTIFICATIONS_WORDS[lang].sendingDomain}
          action={platformCan(account, "settings") ? platformSendingDomainAction : null}
          display={ADMIN_LANG_FACTS[lang].tag}
          timeZone={PLATFORM_TIME_ZONE}
        />
      )}
      <nav aria-label={w.showsLabel} className={CHIP_STRIP}>
        {EMAIL_SHOWS.map((key) => (
          <Link
            key={key}
            href={key === "all" ? "/admin/platform/emails" : `/admin/platform/emails?show=${key}`}
            aria-current={show === key ? "page" : undefined}
            className={`${CHIP_ITEM} inline-flex min-h-9 items-center rounded-pill px-4 text-sm ${show === key ? "bg-inverse text-inverse-ink" : "border border-edge text-ink hover:bg-sunken"}`}
          >
            {fillWords(w.shows[key], { n: counts[key] })}
          </Link>
        ))}
      </nav>
      <Card compact>
        {emailsShown(emails, show).length === 0 && show !== "all" ? (
          <EmptyState compact title={w.noneShown} />
        ) : (
          <EmailLog timeZone={PLATFORM_TIME_ZONE} emails={emailsShown(emails, show)} base="/admin/platform/emails" showStore locale={ADMIN_LANG_FACTS[lang].locale} words={NOTIFICATIONS_WORDS[lang]} now={drawnAt.getTime()} quietUnsent={!settings} />
        )}
      </Card>
    </div>
  );
}
