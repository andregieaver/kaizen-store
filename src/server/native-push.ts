import "server-only";

import { createSign, sign } from "node:crypto";
import { connect } from "node:http2";

import { nativePushEnv, type ApnsKey, type FirebaseAccount } from "@/lib/env";
import { NATIVE_APP_ID } from "@/lib/native-app";
import {
  APNS_HOSTS,
  apnsOutcome,
  apnsRequest,
  base64url,
  fcmMessage,
  fcmOutcome,
  jwtInput,
  type NativeOutcome,
  type NativePayload,
  type NativePlatform,
} from "@/lib/native-push";

import { log } from "./log";

/**
 * Push to the phone app (D919, `docs/mobile-app.md`): one notification to one device, through Firebase Cloud Messaging's HTTP v1 API for
 * Android and Apple's APNs for iPhone, with no SDK (each is a signed token and one request). Settings from `nativePushEnv()`; a platform
 * without them is `off`. `src/server/push.ts` decides who gets what and keeps the devices; this only sends. Never throws.
 */

export type NativeDevice = { platform: NativePlatform; token: string };
/** `off`: that platform is not set up here, so nothing was tried and the device is left as it is. */
export type NativeSender = (device: NativeDevice, payload: NativePayload, ttlSeconds: number) => Promise<NativeOutcome | "off">;

function settings(): ReturnType<typeof nativePushEnv> {
  try {
    return nativePushEnv();
  } catch (error) {
    log("error", "push.app_keys_invalid", {}, error);
    return { fcm: null, apns: null };
  }
}

/** The platforms the app's devices can be sent to now: offered on Your account only for these. */
export function nativePushPlatforms(): NativePlatform[] {
  const { fcm, apns } = settings();
  return [...(fcm ? (["android"] as const) : []), ...(apns ? (["ios"] as const) : [])];
}

/** The service account's assertion for Google's token endpoint (RS256), good for an hour. */
export function googleAssertion(account: FirebaseAccount, nowSeconds: number): string {
  const input = jwtInput(
    { alg: "RS256", typ: "JWT" },
    {
      iss: account.clientEmail,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    },
  );
  const signer = createSign("RSA-SHA256");
  signer.update(input);
  return `${input}.${base64url(signer.sign(account.privateKey))}`;
}

/** The provider token APNs takes (ES256, the signature as r and s, not DER). Apple wants a new one at most hourly and refuses one older. */
export function apnsToken(key: ApnsKey, nowSeconds: number): string {
  const input = jwtInput({ alg: "ES256", kid: key.keyId }, { iss: key.teamId, iat: nowSeconds });
  return `${input}.${base64url(sign("sha256", Buffer.from(input), { key: key.key, dsaEncoding: "ieee-p1363" }))}`;
}

// Each kept for the instance's life until shortly before it is due: Google's access token lasts an hour, Apple asks for a new one within it.
let google: { account: string; token: string; until: number } | null = null;
let apple: { key: string; token: string; until: number } | null = null;

async function googleAccessToken(account: FirebaseAccount): Promise<string | null> {
  const now = Date.now();
  if (google && google.account === account.clientEmail && now < google.until) return google.token;
  try {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: googleAssertion(account, Math.floor(now / 1000)) }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await response.json().catch(() => ({}))) as { access_token?: unknown; expires_in?: unknown };
    if (!response.ok || typeof data.access_token !== "string") {
      log("error", "push.fcm_token_failed", { status: response.status });
      return null;
    }
    const seconds = typeof data.expires_in === "number" ? data.expires_in : 3600;
    google = { account: account.clientEmail, token: data.access_token, until: now + (seconds - 120) * 1000 };
    return google.token;
  } catch (error) {
    log("error", "push.fcm_token_failed", {}, error);
    return null;
  }
}

function appleProviderToken(key: ApnsKey): string {
  const now = Date.now();
  if (apple && apple.key === key.keyId && now < apple.until) return apple.token;
  apple = { key: key.keyId, token: apnsToken(key, Math.floor(now / 1000)), until: now + 40 * 60_000 };
  return apple.token;
}

async function sendFcm(account: FirebaseAccount, token: string, payload: NativePayload, ttlSeconds: number): Promise<NativeOutcome> {
  const bearer = await googleAccessToken(account);
  if (!bearer) return "failed";
  const response = await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.projectId)}/messages:send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${bearer}`, "Content-Type": "application/json" },
    body: JSON.stringify(fcmMessage(token, payload, ttlSeconds)),
    signal: AbortSignal.timeout(5000),
  });
  const outcome = fcmOutcome(response.status, await response.text().catch(() => ""));
  if (response.status === 401) google = null;
  return outcome;
}

/** One POST over HTTP/2, which APNs requires (Node's fetch speaks HTTP/1.1): the status and the body, or a throw within `timeoutMs`. */
function http2Post(origin: string, path: string, headers: Record<string, string>, body: string, timeoutMs = 5000): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const session = connect(origin);
    let settled = false;
    const finish = (then: () => void) => {
      if (settled) return;
      settled = true;
      session.close();
      then();
    };
    session.on("error", (error) => finish(() => reject(error)));
    const request = session.request({ ":method": "POST", ":path": path, "content-type": "application/json", ...headers });
    request.setTimeout(timeoutMs, () => {
      request.close();
      finish(() => reject(new Error("APNs did not answer in time")));
    });
    let status = 0;
    const chunks: Buffer[] = [];
    request.on("response", (head) => {
      status = Number(head[":status"]);
    });
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => finish(() => resolve({ status, body: Buffer.concat(chunks).toString("utf8") })));
    request.on("error", (error) => finish(() => reject(error)));
    request.end(body);
  });
}

async function sendApns(key: ApnsKey, token: string, payload: NativePayload, ttlSeconds: number): Promise<NativeOutcome> {
  const request = apnsRequest(token, payload, ttlSeconds, Math.floor(Date.now() / 1000), NATIVE_APP_ID);
  const headers = { ...request.headers, authorization: `bearer ${appleProviderToken(key)}` };
  const store = await http2Post(APNS_HOSTS.production, request.path, headers, request.body);
  const outcome = apnsOutcome(store.status, store.body);
  if (store.status === 403) apple = null;
  if (outcome !== "bad-token") return outcome;
  // Unknown to the store's service: a phone with a build from Xcode has the sandbox's token. Unknown to both, it is gone.
  const sandbox = await http2Post(APNS_HOSTS.sandbox, request.path, headers, request.body);
  const again = apnsOutcome(sandbox.status, sandbox.body);
  return again === "bad-token" ? "gone" : again;
}

/** Sends one notification to one device of the app with the settings of the moment. Never throws: a failure is `failed`, logged. */
export const realNativeSender: NativeSender = async (device, payload, ttlSeconds) => {
  const { fcm, apns } = settings();
  try {
    if (device.platform === "android") return fcm ? await sendFcm(fcm, device.token, payload, ttlSeconds) : "off";
    return apns ? await sendApns(apns, device.token, payload, ttlSeconds) : "off";
  } catch (error) {
    log("warn", "push.app_send_failed", { platform: device.platform }, error);
    return "failed";
  }
};
