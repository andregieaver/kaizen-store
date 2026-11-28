/**
 * Push to the phone app (D919, `docs/mobile-app.md`), the pure part: the message each phone's own push service takes (Firebase Cloud
 * Messaging for Android, Apple's APNs for iPhone) and how its answer is read. Web Push (D361) never reaches the app's web view, so a device
 * in the app is a token from one of these two (`commerce.push_devices`), sent by `src/server/native-push.ts`.
 */

export type NativePlatform = "android" | "ios";

/** What a notification says and where a press opens: the same as a browser's (`newOrderPush()` and the others in `src/server/push.ts`). */
export type NativePayload = { title: string; body: string; url: string; tag: string };

/** `gone`: the push service says the token is dead (the app was removed, or the token replaced), so the device is removed. */
export type NativeOutcome = "sent" | "gone" | "failed";

/** The Android notification channel the app makes (`startNativeApp()`) and every message names; Android shows its name in the settings. */
export const ANDROID_CHANNEL = "kaizena-flow";
/** The notification icon on Android: a white shape of the mark, drawn into the app (`android/app/src/main/res/drawable-*`). */
export const ANDROID_ICON = "ic_stat_notify";
/** Apple's two push services: the app built for the stores answers on the first, one built from Xcode for a phone on the second. */
export const APNS_HOSTS = { production: "https://api.push.apple.com", sandbox: "https://api.sandbox.push.apple.com" } as const;

/** A notification for Firebase Cloud Messaging's HTTP v1 API (`projects/{id}/messages:send`): shown at once, kept `ttlSeconds` at most. */
export function fcmMessage(token: string, payload: NativePayload, ttlSeconds: number) {
  return {
    message: {
      token,
      notification: { title: payload.title, body: payload.body },
      // Read by the app when the notification is pressed (`pushNotificationActionPerformed`); FCM wants strings only.
      data: { url: payload.url, tag: payload.tag },
      android: {
        // A notification the person sees: high, or a phone asleep holds it back.
        priority: "HIGH",
        ttl: `${ttlSeconds}s`,
        collapse_key: payload.tag.slice(0, 64),
        notification: { channel_id: ANDROID_CHANNEL, icon: ANDROID_ICON, tag: payload.tag },
      },
    },
  };
}

/** What Firebase's answer means: dead tokens are `gone` (not found, unregistered, another project's), anything else not sent is `failed`. */
export function fcmOutcome(status: number, body: string): NativeOutcome {
  if (status >= 200 && status < 300) return "sent";
  if (status === 404) return "gone";
  let code = "";
  let message = "";
  try {
    const error = (JSON.parse(body) as { error?: { message?: string; details?: { errorCode?: string }[] } }).error;
    code = error?.details?.find((detail) => typeof detail?.errorCode === "string")?.errorCode ?? "";
    message = error?.message ?? "";
  } catch {
    // Not JSON: a failure to retry, never a reason to forget the device.
  }
  if (code === "UNREGISTERED" || code === "SENDER_ID_MISMATCH") return "gone";
  if (status === 400 && code === "INVALID_ARGUMENT" && /registration token/i.test(message)) return "gone";
  return "failed";
}

/** A notification for APNs (HTTP/2, `POST /3/device/{token}`): its headers and body. Kept `ttlSeconds` at most; a newer one of the same tag replaces it. */
export function apnsRequest(token: string, payload: NativePayload, ttlSeconds: number, nowSeconds: number, topic: string) {
  return {
    path: `/3/device/${token}`,
    headers: {
      "apns-topic": topic,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-expiration": String(nowSeconds + ttlSeconds),
      "apns-collapse-id": payload.tag.slice(0, 64),
    },
    body: JSON.stringify({ aps: { alert: { title: payload.title, body: payload.body }, sound: "default" }, url: payload.url, tag: payload.tag }),
  };
}

/**
 * What Apple's answer means. `bad-token` (400 BadDeviceToken) is a token Apple does not know on that service: on the store's it may be a
 * build from Xcode, whose tokens are the sandbox's, so the sender asks the sandbox before it calls the device gone.
 */
export function apnsOutcome(status: number, body: string): NativeOutcome | "bad-token" {
  if (status === 200) return "sent";
  let reason = "";
  try {
    reason = String((JSON.parse(body) as { reason?: unknown }).reason ?? "");
  } catch {
    // No reason: a failure to retry.
  }
  if (status === 410 || reason === "Unregistered" || reason === "DeviceTokenNotForTopic") return "gone";
  if (reason === "BadDeviceToken") return "bad-token";
  return "failed";
}

/** A JSON object as base64url, the parts of a JWT. */
export function base64url(value: string | Uint8Array): string {
  return Buffer.from(value).toString("base64").replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** The signed part of a JWT, `header.claims`: Google's for a service account (RS256) and Apple's for a push key (ES256). */
export function jwtInput(header: Record<string, unknown>, claims: Record<string, unknown>): string {
  return `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(claims))}`;
}
