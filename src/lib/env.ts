import { z } from "zod";

export { publicEnv, type PublicEnv } from "./public-env";

const serverSchema = z.object({
  DATABASE_URL: z.string().startsWith("postgres"),
});

export type ServerEnv = z.infer<typeof serverSchema>;

/** Reads server-only secrets. Never import this from client code. */
export function serverEnv(
  source: Record<string, string | undefined> = {
    DATABASE_URL: process.env.DATABASE_URL,
  },
): ServerEnv {
  const parsed = serverSchema.safeParse(source);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((issue) => issue.path.join("."));
    throw new Error(`Invalid or missing environment: ${missing.join(", ")}`);
  }
  return parsed.data;
}

/**
 * The incident autopilot's wake (D895): the scheduled Claude Code task's API trigger id and that task's own token, made by the owner in
 * claude.ai (it can start that one task and nothing else). Null without both: the app then sends no wakes and the nightly run covers all.
 */
export function autopilotWakeEnv(
  source: Record<string, string | undefined> = {
    AUTOPILOT_FIRE_TOKEN: process.env.AUTOPILOT_FIRE_TOKEN,
    AUTOPILOT_TRIGGER_ID: process.env.AUTOPILOT_TRIGGER_ID,
  },
): { token: string; triggerId: string } | null {
  const token = source.AUTOPILOT_FIRE_TOKEN?.trim();
  const triggerId = source.AUTOPILOT_TRIGGER_ID?.trim();
  if (!token || !triggerId) return null;
  if (!/^[A-Za-z0-9_-]{4,128}$/.test(triggerId)) throw new Error("AUTOPILOT_TRIGGER_ID must be the scheduled task's trigger id (letters, digits, _ and -).");
  return { token, triggerId };
}

/**
 * The light tracer (D1080, `services/light`): where a showroom's room is posted to have its light worked out. Null when it is not set:
 * every showroom then keeps the ordinary look. The service holds no key and asks for none: it writes only to addresses this server signed.
 */
export function showroomLightUrl(source: Record<string, string | undefined> = { SHOWROOM_LIGHT_URL: process.env.SHOWROOM_LIGHT_URL }): string | null {
  const url = source.SHOWROOM_LIGHT_URL?.trim();
  if (!url) return null;
  if (!/^https:\/\/[a-z0-9.-]+\.modal\.run\/?$/.test(url)) throw new Error("SHOWROOM_LIGHT_URL must be the light service's own address (https://….modal.run).");
  return url;
}

/**
 * Recommand, Kaizena Flow's Peppol access point (D1042, `docs/peppol-access-points.md`): an API key of Kaizena Flow's team there, its id and
 * its secret (HTTP Basic). Null without both: documents to buyers who receive e-invoices then wait and go by email (D463).
 * `RECOMMAND_TEST_URL` points the calls at a stand-in, and only at one on this machine, so no setting can send a document anywhere else.
 */
export function recommandEnv(
  source: Record<string, string | undefined> = {
    RECOMMAND_API_KEY_ID: process.env.RECOMMAND_API_KEY_ID,
    RECOMMAND_API_SECRET: process.env.RECOMMAND_API_SECRET,
    RECOMMAND_TEST_URL: process.env.RECOMMAND_TEST_URL,
  },
): { keyId: string; secret: string; url: string } | null {
  const keyId = source.RECOMMAND_API_KEY_ID?.trim();
  const secret = source.RECOMMAND_API_SECRET?.trim();
  if (!keyId || !secret) return null;
  const test = source.RECOMMAND_TEST_URL?.trim();
  if (test) {
    const url = new URL(test);
    if (url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname)) throw new Error("RECOMMAND_TEST_URL must be a stand-in on this machine.");
    return { keyId, secret, url: url.origin };
  }
  return { keyId, secret, url: "https://app.recommand.eu" };
}

/** The Azure regions narrations may be made in (D1001): the EU's and the EEA's, so the lessons' words are processed there (D10). */
export const SPEECH_REGIONS = ["northeurope", "westeurope", "swedencentral", "germanywestcentral", "francecentral", "italynorth", "polandcentral", "spaincentral", "norwayeast"] as const;

/**
 * Azure AI Speech, for lessons read aloud (D1001, `docs/courses.md` C3b.1): the resource's key and its region, one of `SPEECH_REGIONS`.
 * Null without a key: lessons are then not read aloud, and the admin says so. `SPEECH_TEST_URL` points the calls at a stand-in, and only
 * at one on this machine (`127.0.0.1` or `localhost`), so no setting can send a lesson anywhere else.
 */
export function speechEnv(
  source: Record<string, string | undefined> = {
    AZURE_SPEECH_KEY: process.env.AZURE_SPEECH_KEY,
    AZURE_SPEECH_REGION: process.env.AZURE_SPEECH_REGION,
    SPEECH_TEST_URL: process.env.SPEECH_TEST_URL,
  },
): { key: string; region: string; url: string } | null {
  const key = source.AZURE_SPEECH_KEY?.trim();
  if (!key) return null;
  const region = (source.AZURE_SPEECH_REGION?.trim() || "northeurope").toLowerCase();
  if (!(SPEECH_REGIONS as readonly string[]).includes(region)) throw new Error(`AZURE_SPEECH_REGION must be one of ${SPEECH_REGIONS.join(", ")}.`);
  const test = source.SPEECH_TEST_URL?.trim();
  if (test) {
    const url = new URL(test);
    if (url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname)) throw new Error("SPEECH_TEST_URL must be a stand-in on this machine.");
    return { key, region, url: url.toString() };
  }
  return { key, region, url: `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1` };
}

/** The speech regions that make batch avatar video (D1004): an EU resource elsewhere reads lessons aloud but presents none. */
export const AVATAR_REGIONS = ["northeurope", "westeurope", "swedencentral", "francecentral", "italynorth"] as const;

/**
 * Azure AI Speech's batch avatar API, for lessons presented by a stock AI presenter (D1004, `docs/courses.md` C3b.3): the same key and
 * region as `speechEnv`, and the address its video jobs are made at. Null without a key, or in a region that makes no avatar video. A
 * `SPEECH_TEST_URL` stand-in on this machine answers these calls too.
 */
export function avatarEnv(
  source: Record<string, string | undefined> = {
    AZURE_SPEECH_KEY: process.env.AZURE_SPEECH_KEY,
    AZURE_SPEECH_REGION: process.env.AZURE_SPEECH_REGION,
    SPEECH_TEST_URL: process.env.SPEECH_TEST_URL,
  },
): { key: string; region: string; base: string } | null {
  const speech = speechEnv(source);
  if (!speech || !(AVATAR_REGIONS as readonly string[]).includes(speech.region)) return null;
  const test = source.SPEECH_TEST_URL?.trim();
  return { key: speech.key, region: speech.region, base: test ? new URL(test).origin : `https://${speech.region}.api.cognitive.microsoft.com` };
}

/**
 * Vercel's log drain for usage (D314, `docs/capacity.md` step 1.4): the secret it signs with and the sampling rate it was made with
 * (1 unless set, between 0 and 1). Null without a secret: the drain route is then off.
 */
export function usageDrainEnv(
  source: Record<string, string | undefined> = {
    USAGE_DRAIN_SECRET: process.env.USAGE_DRAIN_SECRET,
    USAGE_DRAIN_SAMPLE_RATE: process.env.USAGE_DRAIN_SAMPLE_RATE,
  },
): { secret: string; sampleRate: number } | null {
  const secret = source.USAGE_DRAIN_SECRET?.trim();
  if (!secret) return null;
  const rate = source.USAGE_DRAIN_SAMPLE_RATE?.trim() ? Number(source.USAGE_DRAIN_SAMPLE_RATE) : 1;
  if (!(rate > 0 && rate <= 1)) throw new Error("USAGE_DRAIN_SAMPLE_RATE must be a number above 0 and at most 1.");
  return { secret, sampleRate: rate };
}

/**
 * Domain Connect's signing key (D315 6): the private key (PEM, PKCS#8 or RSA), with `\n` written as two characters allowed so it fits one
 * variable. Null without it: *Connect automatically* is then not offered.
 */
export function domainConnectKey(source: Record<string, string | undefined> = { DOMAIN_CONNECT_PRIVATE_KEY: process.env.DOMAIN_CONNECT_PRIVATE_KEY }): string | null {
  const raw = source.DOMAIN_CONNECT_PRIVATE_KEY?.trim();
  if (!raw) return null;
  const pem = raw.replace(/\\n/g, "\n");
  if (!/^-----BEGIN (RSA )?PRIVATE KEY-----/.test(pem)) throw new Error("DOMAIN_CONNECT_PRIVATE_KEY must be a PEM private key.");
  return pem;
}

/**
 * Kaizen Life's account link (docs/life-work-summary.md 3.3): Kaizena Flow's own ES256 private key (PEM, PKCS#8), which signs what it
 * asks Kaizen Life, and Kaizen Life's public key (PEM, SPKI), which checks what Kaizen Life asks here; `\n` written as two characters
 * is allowed, so each fits one variable. Null without both: nothing is linked, and the link's doors refuse everything.
 */
export function kaizenLifeLinkKeys(
  source: Record<string, string | undefined> = {
    KAIZEN_LIFE_LINK_PRIVATE_KEY: process.env.KAIZEN_LIFE_LINK_PRIVATE_KEY,
    KAIZEN_LIFE_LINK_PUBLIC_KEY: process.env.KAIZEN_LIFE_LINK_PUBLIC_KEY,
  },
): { privateKey: string; lifePublicKey: string } | null {
  const own = source.KAIZEN_LIFE_LINK_PRIVATE_KEY?.trim().replace(/\\n/g, "\n");
  const life = source.KAIZEN_LIFE_LINK_PUBLIC_KEY?.trim().replace(/\\n/g, "\n");
  if (!own || !life) return null;
  if (!/^-----BEGIN PRIVATE KEY-----/.test(own)) throw new Error("KAIZEN_LIFE_LINK_PRIVATE_KEY must be a PEM (PKCS#8) private key.");
  if (!/^-----BEGIN PUBLIC KEY-----/.test(life)) throw new Error("KAIZEN_LIFE_LINK_PUBLIC_KEY must be a PEM (SPKI) public key.");
  return { privateKey: own, lifePublicKey: life };
}

/**
 * The admin's Web Push keys (D361): the VAPID key pair (base64url, as `web-push generate-vapid-keys` prints them) and who the push services
 * may contact (`mailto:` or a web address; Kaizena Flow's site by default). Null without both keys: notifications are then not offered.
 */
export function vapidEnv(
  source: Record<string, string | undefined> = {
    VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
    VAPID_SUBJECT: process.env.VAPID_SUBJECT,
  },
): { publicKey: string; privateKey: string; subject: string } | null {
  const publicKey = source.VAPID_PUBLIC_KEY?.trim();
  const privateKey = source.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;
  if (!/^[A-Za-z0-9_-]{80,100}$/.test(publicKey) || !/^[A-Za-z0-9_-]{40,50}$/.test(privateKey)) throw new Error("VAPID keys must be base64url, as web-push generates them.");
  const subject = source.VAPID_SUBJECT?.trim() || "https://kaizenaflow.com";
  if (!/^(mailto:|https:\/\/)/.test(subject)) throw new Error("VAPID_SUBJECT must start with mailto: or https://.");
  return { publicKey, privateKey, subject };
}

/**
 * The phone app's link files (D908, `docs/mobile-app.md`): Apple's team id (ten letters and digits, Apple Developer → Membership), for
 * `/.well-known/apple-app-site-association`, and the SHA-256 fingerprints of the keys the Android app is signed with (the upload key's and
 * Google Play's app signing key's, comma-separated, as Play Console → App integrity shows them), for `/.well-known/assetlinks.json`. Each
 * file answers 404 while its setting is empty, and email sign-in links then open in the browser as before.
 */
export function appLinksEnv(
  source: Record<string, string | undefined> = {
    APPLE_TEAM_ID: process.env.APPLE_TEAM_ID,
    ANDROID_APP_SHA256: process.env.ANDROID_APP_SHA256,
  },
): { appleTeamId: string | null; androidFingerprints: string[] } {
  const appleTeamId = source.APPLE_TEAM_ID?.trim().toUpperCase() || null;
  if (appleTeamId && !/^[A-Z0-9]{10}$/.test(appleTeamId)) throw new Error("APPLE_TEAM_ID must be the ten letters and digits of the Apple team id.");
  const androidFingerprints = (source.ANDROID_APP_SHA256 ?? "")
    .split(",")
    .map((value) => value.trim().toUpperCase())
    .filter(Boolean);
  for (const fingerprint of androidFingerprints) {
    if (!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fingerprint)) throw new Error("ANDROID_APP_SHA256 must be SHA-256 fingerprints written AA:BB:…, comma-separated.");
  }
  return { appleTeamId, androidFingerprints };
}

export type FirebaseAccount = { projectId: string; clientEmail: string; privateKey: string };
export type ApnsKey = { key: string; keyId: string; teamId: string };

/**
 * Push to the phone app (D919, `docs/mobile-app.md`): for Android, the Firebase project's service account
 * (`FIREBASE_SERVICE_ACCOUNT_JSON`, the whole JSON file Firebase gives, Project settings → Service accounts); for iPhone, an APNs key
 * (`APNS_KEY`, the `.p8` file's text, `\n` written as two characters allowed; `APNS_KEY_ID`, its ten-character id) and Apple's team id
 * (`APPLE_TEAM_ID`, also the link file's). Each platform is null without its settings: the app's switch then says notifications are off.
 */
export function nativePushEnv(
  source: Record<string, string | undefined> = {
    FIREBASE_SERVICE_ACCOUNT_JSON: process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
    APNS_KEY: process.env.APNS_KEY,
    APNS_KEY_ID: process.env.APNS_KEY_ID,
    APPLE_TEAM_ID: process.env.APPLE_TEAM_ID,
  },
): { fcm: FirebaseAccount | null; apns: ApnsKey | null } {
  let fcm: FirebaseAccount | null = null;
  const json = source.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (json) {
    let parsed: { project_id?: unknown; client_email?: unknown; private_key?: unknown };
    try {
      parsed = JSON.parse(json);
    } catch {
      throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must be the service account's whole JSON file.");
    }
    const { project_id: projectId, client_email: clientEmail, private_key: privateKey } = parsed;
    if (typeof projectId !== "string" || !/^[a-z][a-z0-9-]{4,29}$/.test(projectId)) throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON has no project_id.");
    if (typeof clientEmail !== "string" || !clientEmail.endsWith(".iam.gserviceaccount.com")) throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON has no service account email.");
    if (typeof privateKey !== "string" || !privateKey.includes("PRIVATE KEY")) throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON has no private key.");
    fcm = { projectId, clientEmail, privateKey: privateKey.replaceAll("\\n", "\n") };
  }
  let apns: ApnsKey | null = null;
  const key = source.APNS_KEY?.replaceAll("\\n", "\n").trim();
  const keyId = source.APNS_KEY_ID?.trim().toUpperCase();
  const teamId = source.APPLE_TEAM_ID?.trim().toUpperCase();
  if (key && keyId && teamId) {
    if (!key.includes("PRIVATE KEY")) throw new Error("APNS_KEY must be the text of the .p8 key file.");
    if (!/^[A-Z0-9]{10}$/.test(keyId)) throw new Error("APNS_KEY_ID must be the key's ten letters and digits.");
    if (!/^[A-Z0-9]{10}$/.test(teamId)) throw new Error("APPLE_TEAM_ID must be the ten letters and digits of the Apple team id.");
    apns = { key, keyId, teamId };
  }
  return { fcm, apns };
}

/**
 * Kaizena Flow's own Google OAuth client for customers' *Sign in with Google* (D375): its id and secret, from Google Cloud's console, with
 * `{SITE_URL}/api/auth/google/callback` as its one redirect address. Null without both: the button is not shown anywhere.
 */
export function googleEnv(
  source: Record<string, string | undefined> = { GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET },
): { clientId: string; clientSecret: string } | null {
  const clientId = source.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = source.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  if (!/^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(clientId)) throw new Error("GOOGLE_CLIENT_ID must be a Google OAuth client id (….apps.googleusercontent.com).");
  return { clientId, clientSecret };
}

/**
 * Kaizena Flow's consumer token from Tripletex for one environment (D453): what Tripletex gives an approved integration, used with
 * an owner's employee token to open a session. Null when not set: then only a company's own API token connects.
 */
export function tripletexConsumerToken(
  mode: "test" | "live",
  source: Record<string, string | undefined> = {
    TRIPLETEX_CONSUMER_TOKEN: process.env.TRIPLETEX_CONSUMER_TOKEN,
    TRIPLETEX_TEST_CONSUMER_TOKEN: process.env.TRIPLETEX_TEST_CONSUMER_TOKEN,
  },
): string | null {
  const value = (mode === "live" ? source.TRIPLETEX_CONSUMER_TOKEN : source.TRIPLETEX_TEST_CONSUMER_TOKEN)?.trim();
  if (!value) return null;
  if (!/^[A-Za-z0-9._~+/=-]{16,2000}$/.test(value)) throw new Error("TRIPLETEX_CONSUMER_TOKEN must be the consumer token Tripletex gave Kaizena Flow.");
  return value;
}

/**
 * Kaizena Flow's app at Fiken (D460): its OAuth2 client id and secret, from the app made under Fiken's user settings → API (a developer's
 * account). Without them the Fiken page says it is not available yet. Confidential client: the secret stays on the server.
 */
export function fikenEnv(
  source: Record<string, string | undefined> = {
    FIKEN_CLIENT_ID: process.env.FIKEN_CLIENT_ID,
    FIKEN_CLIENT_SECRET: process.env.FIKEN_CLIENT_SECRET,
  },
): { clientId: string; clientSecret: string } | null {
  const clientId = source.FIKEN_CLIENT_ID?.trim();
  const clientSecret = source.FIKEN_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  if (!/^[A-Za-z0-9._-]{8,128}$/.test(clientId)) throw new Error("FIKEN_CLIENT_ID must be the client id of Kaizena Flow's app at Fiken.");
  if (clientSecret.length < 8 || clientSecret.length > 256 || /\s/.test(clientSecret)) throw new Error("FIKEN_CLIENT_SECRET must be the client secret of Kaizena Flow's app at Fiken.");
  return { clientId, clientSecret };
}

/**
 * Kaizena Flow's partner app at Airwallex (D599, `docs/agent-spending.md` 5): its OAuth client id and secret from Airwallex's partner
 * program, and which Airwallex it talks to (`sandbox` until `AIRWALLEX_MODE=live`). Owners connect their own Airwallex account to it for the
 * AI's single-use cards. Null without both: the wallet says it is not available yet. Confidential client: the secret stays on the server.
 */
export function airwallexEnv(
  source: Record<string, string | undefined> = {
    AIRWALLEX_CLIENT_ID: process.env.AIRWALLEX_CLIENT_ID,
    AIRWALLEX_CLIENT_SECRET: process.env.AIRWALLEX_CLIENT_SECRET,
    AIRWALLEX_MODE: process.env.AIRWALLEX_MODE,
  },
): { clientId: string; clientSecret: string; mode: "sandbox" | "live" } | null {
  const clientId = source.AIRWALLEX_CLIENT_ID?.trim();
  const clientSecret = source.AIRWALLEX_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  if (!/^[A-Za-z0-9._-]{8,128}$/.test(clientId)) throw new Error("AIRWALLEX_CLIENT_ID must be the client id of Kaizena Flow's partner app at Airwallex.");
  if (clientSecret.length < 8 || clientSecret.length > 512 || /\s/.test(clientSecret)) throw new Error("AIRWALLEX_CLIENT_SECRET must be the client secret of Kaizena Flow's partner app at Airwallex.");
  const mode = source.AIRWALLEX_MODE?.trim() || "sandbox";
  if (mode !== "sandbox" && mode !== "live") throw new Error("AIRWALLEX_MODE must be sandbox or live.");
  return { clientId, clientSecret, mode };
}

/**
 * Kaizena Flow's own Shopify app for moving a shop in (D445 step 2, `docs/moving-from-shopify.md` 4.2, `shopify/shopify.app.toml`): its
 * client id and secret from Shopify's Dev Dashboard, with `{SITE_URL}/api/shopify/callback` as its redirect address. `SHOPIFY_ALL_ORDERS=1`
 * once Shopify has approved `read_all_orders` for the app. Null without both: *Connect Shopify* is not offered and the files stay the way in.
 */
export function shopifyEnv(
  source: Record<string, string | undefined> = {
    SHOPIFY_CLIENT_ID: process.env.SHOPIFY_CLIENT_ID,
    SHOPIFY_CLIENT_SECRET: process.env.SHOPIFY_CLIENT_SECRET,
    SHOPIFY_ALL_ORDERS: process.env.SHOPIFY_ALL_ORDERS,
  },
): { clientId: string; clientSecret: string; allOrders: boolean } | null {
  const clientId = source.SHOPIFY_CLIENT_ID?.trim();
  const clientSecret = source.SHOPIFY_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(clientId)) throw new Error("SHOPIFY_CLIENT_ID must be the app's client id from Shopify's Dev Dashboard.");
  return { clientId, clientSecret, allOrders: source.SHOPIFY_ALL_ORDERS?.trim() === "1" };
}

/**
 * Kaizena Flow's Sendcloud Tech Partner id (D483, `docs/sendcloud-labels.md`), sent as `Sendcloud-Partner-Id` on every call once
 * Sendcloud has approved the integration; Sendcloud refuses an id it does not know, so it stays unset until then. Null without it.
 */
export function sendcloudPartnerId(source: Record<string, string | undefined> = { SENDCLOUD_PARTNER_ID: process.env.SENDCLOUD_PARTNER_ID }): string | null {
  const id = source.SENDCLOUD_PARTNER_ID?.trim();
  if (!id) return null;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error("SENDCLOUD_PARTNER_ID must be the partner UUID Sendcloud gave.");
  return id;
}

/**
 * Kaizena Flow's own app at eBay (D555): its client id and secret from eBay's developer program, and its RuName (eBay's name for the app's
 * registered return address, `{SITE_URL}/api/integrations/ebay/callback`). Null without all three: eBay is not offered.
 */
export function ebayApp(
  source: Record<string, string | undefined> = { EBAY_CLIENT_ID: process.env.EBAY_CLIENT_ID, EBAY_CLIENT_SECRET: process.env.EBAY_CLIENT_SECRET, EBAY_RU_NAME: process.env.EBAY_RU_NAME },
): { clientId: string; clientSecret: string; ruName: string } | null {
  const clientId = source.EBAY_CLIENT_ID?.trim();
  const clientSecret = source.EBAY_CLIENT_SECRET?.trim();
  const ruName = source.EBAY_RU_NAME?.trim();
  if (!clientId || !clientSecret || !ruName) return null;
  if (!/^[A-Za-z0-9._-]{8,128}$/.test(clientId)) throw new Error("EBAY_CLIENT_ID must be the App ID of Kaizena Flow's app at eBay.");
  if (clientSecret.length < 8 || clientSecret.length > 256 || /\s/.test(clientSecret)) throw new Error("EBAY_CLIENT_SECRET must be the Cert ID of Kaizena Flow's app at eBay.");
  if (!/^[A-Za-z0-9._-]{4,200}$/.test(ruName)) throw new Error("EBAY_RU_NAME must be the RuName eBay gave the app's return address.");
  return { clientId, clientSecret, ruName };
}

/**
 * Kaizena Flow's public integration at Canva (D898, `docs/design-tools.md`): its client id and secret from Canva's Developer Portal, with
 * `{SITE_URL}/api/integrations/canva/callback` as its redirect URL and `{SITE_URL}/api/integrations/canva/return` as its return URL. Null
 * without both: nothing Canva is offered.
 */
export function canvaApp(
  source: Record<string, string | undefined> = { CANVA_CLIENT_ID: process.env.CANVA_CLIENT_ID, CANVA_CLIENT_SECRET: process.env.CANVA_CLIENT_SECRET },
): { clientId: string; clientSecret: string } | null {
  const clientId = source.CANVA_CLIENT_ID?.trim();
  const clientSecret = source.CANVA_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  if (!/^[A-Za-z0-9_-]{6,128}$/.test(clientId)) throw new Error("CANVA_CLIENT_ID must be the client ID of Kaizena Flow's integration at Canva.");
  if (clientSecret.length < 8 || clientSecret.length > 512 || /\s/.test(clientSecret)) throw new Error("CANVA_CLIENT_SECRET must be the client secret of Kaizena Flow's integration at Canva.");
  return { clientId, clientSecret };
}

export type SesEnv = { accessKeyId: string; secretAccessKey: string; region: string; configurationSet: string | null; topicArn: string | null };

/**
 * Amazon SES for bulk marketing email (D748 section 10, D872): an IAM user's access key with SES's sending and identity rights, the region
 * (Ireland unless told otherwise, and always inside the EU), the configuration set whose events go to SNS, and the SNS topic those events
 * come from (`/api/ses/events` takes no other). Null without both keys: marketing email goes through Resend, as before.
 */
export function sesEnv(
  source: Record<string, string | undefined> = {
    AWS_SES_ACCESS_KEY_ID: process.env.AWS_SES_ACCESS_KEY_ID,
    AWS_SES_SECRET_ACCESS_KEY: process.env.AWS_SES_SECRET_ACCESS_KEY,
    AWS_SES_REGION: process.env.AWS_SES_REGION,
    AWS_SES_CONFIGURATION_SET: process.env.AWS_SES_CONFIGURATION_SET,
    AWS_SES_EVENTS_TOPIC_ARN: process.env.AWS_SES_EVENTS_TOPIC_ARN,
  },
): SesEnv | null {
  const accessKeyId = source.AWS_SES_ACCESS_KEY_ID?.trim();
  const secretAccessKey = source.AWS_SES_SECRET_ACCESS_KEY?.trim();
  if (!accessKeyId || !secretAccessKey) return null;
  if (!/^(AKIA|ASIA)[A-Z0-9]{12,124}$/.test(accessKeyId)) throw new Error("AWS_SES_ACCESS_KEY_ID must be an AWS access key id (AKIA…).");
  if (secretAccessKey.length < 20 || secretAccessKey.length > 128 || /\s/.test(secretAccessKey)) throw new Error("AWS_SES_SECRET_ACCESS_KEY must be the secret of that access key.");
  const region = source.AWS_SES_REGION?.trim() || "eu-west-1";
  // Mail is made and sent inside the EU (CLAUDE.md): an SES region outside it is refused.
  if (!/^eu-(west|central|north|south)-[1-9]$/.test(region)) throw new Error("AWS_SES_REGION must be an SES region inside the EU, such as eu-west-1.");
  const configurationSet = source.AWS_SES_CONFIGURATION_SET?.trim() || null;
  if (configurationSet && !/^[A-Za-z0-9_-]{1,64}$/.test(configurationSet)) throw new Error("AWS_SES_CONFIGURATION_SET must be the name of an SES configuration set.");
  const topicArn = source.AWS_SES_EVENTS_TOPIC_ARN?.trim() || null;
  if (topicArn && !/^arn:aws:sns:eu-[a-z]+-\d:\d{12}:[A-Za-z0-9_-]{1,256}$/.test(topicArn)) throw new Error("AWS_SES_EVENTS_TOPIC_ARN must be the ARN of an SNS topic inside the EU.");
  return { accessKeyId, secretAccessKey, region, configurationSet, topicArn };
}

/**
 * The variables read as they are written, one reader per name (code review step 4.2, FD12). Code asks `envVar("NAME")` and never
 * `process.env` itself, so the names the app reads are one list, a misspelt name is a type error, and `env.scan.test.ts` fails a read
 * written anywhere else. Each read stays the literal words (`process.env`, a dot, the name), which `env-example.scan.test.ts` looks for.
 * Read when called, not at import, so builds and tests run without secrets. A variable with a shape to check (a pair of keys, a url
 * that must be a stand-in) gets a reader of its own below instead of a line here.
 */
const READERS = {
  ADMIN_TWO_STEP: () => process.env.ADMIN_TWO_STEP,
  CRON_SECRET: () => process.env.CRON_SECRET,
  DATABASE_URL: () => process.env.DATABASE_URL,
  FACEBOOK_APP_ID: () => process.env.FACEBOOK_APP_ID,
  FACEBOOK_APP_SECRET: () => process.env.FACEBOOK_APP_SECRET,
  FACEBOOK_LOGIN_CONFIG_ID: () => process.env.FACEBOOK_LOGIN_CONFIG_ID,
  GIFT_CARD_HASH_KEY: () => process.env.GIFT_CARD_HASH_KEY,
  INSTAGRAM_APP_ID: () => process.env.INSTAGRAM_APP_ID,
  INSTAGRAM_APP_SECRET: () => process.env.INSTAGRAM_APP_SECRET,
  KAIZEN_LIFE_SSO: () => process.env.KAIZEN_LIFE_SSO,
  KAIZEN_LIFE_URL: () => process.env.KAIZEN_LIFE_URL,
  LINKEDIN_API_VERSION: () => process.env.LINKEDIN_API_VERSION,
  LINKEDIN_CLIENT_ID: () => process.env.LINKEDIN_CLIENT_ID,
  LINKEDIN_CLIENT_SECRET: () => process.env.LINKEDIN_CLIENT_SECRET,
  LINKEDIN_PAGES: () => process.env.LINKEDIN_PAGES,
  MOLLIE_CLIENT_ID: () => process.env.MOLLIE_CLIENT_ID,
  MOLLIE_CLIENT_SECRET: () => process.env.MOLLIE_CLIENT_SECRET,
  PINTEREST_APP_ID: () => process.env.PINTEREST_APP_ID,
  PINTEREST_APP_SECRET: () => process.env.PINTEREST_APP_SECRET,
  PLAYWRIGHT_CHROMIUM_PATH: () => process.env.PLAYWRIGHT_CHROMIUM_PATH,
  READ_DATABASE_URL: () => process.env.READ_DATABASE_URL,
  RECOVERY_CODE_HASH_KEY: () => process.env.RECOVERY_CODE_HASH_KEY,
  REPLICATE_ALLOW_PRIVATE: () => process.env.REPLICATE_ALLOW_PRIVATE,
  RESEND_WEBHOOK_SECRET: () => process.env.RESEND_WEBHOOK_SECRET,
  SETTINGS_ENCRYPTION_KEY: () => process.env.SETTINGS_ENCRYPTION_KEY,
  SETTINGS_ENCRYPTION_KEY_PREVIOUS: () => process.env.SETTINGS_ENCRYPTION_KEY_PREVIOUS,
  SLACK_CLIENT_ID: () => process.env.SLACK_CLIENT_ID,
  SLACK_CLIENT_SECRET: () => process.env.SLACK_CLIENT_SECRET,
  STATEMENT_LOG: () => process.env.STATEMENT_LOG,
  STRIPE_ALLOW_TEST_URL: () => process.env.STRIPE_ALLOW_TEST_URL,
  STRIPE_PUBLISHABLE_KEY_LIVE: () => process.env.STRIPE_PUBLISHABLE_KEY_LIVE,
  STRIPE_PUBLISHABLE_KEY_TEST: () => process.env.STRIPE_PUBLISHABLE_KEY_TEST,
  STRIPE_SECRET_KEY_LIVE: () => process.env.STRIPE_SECRET_KEY_LIVE,
  STRIPE_SECRET_KEY_TEST: () => process.env.STRIPE_SECRET_KEY_TEST,
  STRIPE_TEST_URL: () => process.env.STRIPE_TEST_URL,
  SUPABASE_SECRET_KEY: () => process.env.SUPABASE_SECRET_KEY,
  SUPPORT_INBOUND_DOMAIN: () => process.env.SUPPORT_INBOUND_DOMAIN,
  TIKTOK_CLIENT_KEY: () => process.env.TIKTOK_CLIENT_KEY,
  TIKTOK_CLIENT_SECRET: () => process.env.TIKTOK_CLIENT_SECRET,
  TIKTOK_PUBLIC: () => process.env.TIKTOK_PUBLIC,
  VERCEL: () => process.env.VERCEL,
  VERCEL_API_TOKEN: () => process.env.VERCEL_API_TOKEN,
  VERCEL_DEPLOY_HOOK_URL: () => process.env.VERCEL_DEPLOY_HOOK_URL,
  VERCEL_GIT_COMMIT_SHA: () => process.env.VERCEL_GIT_COMMIT_SHA,
  VERCEL_PROJECT_ID: () => process.env.VERCEL_PROJECT_ID,
  VERCEL_REGION: () => process.env.VERCEL_REGION,
  VERCEL_TEAM_ID: () => process.env.VERCEL_TEAM_ID,
  VIES_ALLOW_TEST_URL: () => process.env.VIES_ALLOW_TEST_URL,
  VIES_TEST_URL: () => process.env.VIES_TEST_URL,
  VITEST: () => process.env.VITEST,
} as const;

type EnvName = keyof typeof READERS;

/** One variable by name, as written in the environment (not trimmed), or undefined when it is not set. */
export function envVar(name: EnvName): string | undefined {
  return READERS[name]();
}

/** The whole environment, for the readers that take one as their source (`emailSettings(env)`), so a test can hand them its own. */
export function processEnv(): Record<string, string | undefined> {
  return process.env;
}
