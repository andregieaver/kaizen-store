import { describe, expect, it } from "vitest";

import { ANDROID_CHANNEL, ANDROID_ICON, apnsOutcome, apnsRequest, fcmMessage, fcmOutcome } from "./native-push";
import { appDeviceName, deviceName } from "./push";
import { nativeDeviceInput } from "./push-schema";

const PAYLOAD = { title: "New order 1042", body: "kr 499,00 at Fx", url: "https://kaizenaflow.com/admin/fx/orders/1", tag: "order-1042" };
const FCM_TOKEN = `dQw4w9WgXcQ:APA91b${"x".repeat(140)}`;
const APNS_TOKEN = "a".repeat(64);

describe("push to the phone app (D919): what each push service is sent", () => {
  it("asks Firebase for a notification the person sees at once, on the app's channel, with its page", () => {
    expect(fcmMessage(FCM_TOKEN, PAYLOAD, 21600)).toEqual({
      message: {
        token: FCM_TOKEN,
        notification: { title: PAYLOAD.title, body: PAYLOAD.body },
        data: { url: PAYLOAD.url, tag: PAYLOAD.tag },
        android: {
          priority: "HIGH",
          ttl: "21600s",
          collapse_key: "order-1042",
          notification: { channel_id: ANDROID_CHANNEL, icon: ANDROID_ICON, tag: "order-1042" },
        },
      },
    });
  });

  it("asks Apple for an alert to the app, kept until the notice is stale, a newer one of its tag replacing it", () => {
    const request = apnsRequest(APNS_TOKEN, PAYLOAD, 21600, 1_800_000_000, "com.humanweb.kaizenaflow");
    expect(request.path).toBe(`/3/device/${APNS_TOKEN}`);
    expect(request.headers).toEqual({
      "apns-topic": "com.humanweb.kaizenaflow",
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-expiration": "1800021600",
      "apns-collapse-id": "order-1042",
    });
    expect(JSON.parse(request.body)).toEqual({
      aps: { alert: { title: PAYLOAD.title, body: PAYLOAD.body }, sound: "default" },
      url: PAYLOAD.url,
      tag: PAYLOAD.tag,
    });
  });

  it("names nobody: the message holds the notice's own words, its page and tag, and nothing else", () => {
    const sent = JSON.stringify([fcmMessage(FCM_TOKEN, PAYLOAD, 60), apnsRequest(APNS_TOKEN, PAYLOAD, 60, 0, "x").body]);
    expect(sent).not.toMatch(/@|customer|email/i);
  });
});

describe("what a push service's answer means", () => {
  const fcmError = (status: number, errorCode: string, message = "") => JSON.stringify({ error: { code: status, message, details: [{ errorCode }] } });

  it("Firebase: sent, a dead token (forget the device), or a failure to try again", () => {
    expect(fcmOutcome(200, "{}")).toBe("sent");
    expect(fcmOutcome(404, fcmError(404, "UNREGISTERED"))).toBe("gone");
    expect(fcmOutcome(403, fcmError(403, "SENDER_ID_MISMATCH"))).toBe("gone");
    expect(fcmOutcome(400, fcmError(400, "INVALID_ARGUMENT", "The registration token is not a valid FCM registration token"))).toBe("gone");
    expect(fcmOutcome(400, fcmError(400, "INVALID_ARGUMENT", "Invalid JSON payload received."))).toBe("failed");
    expect(fcmOutcome(429, fcmError(429, "QUOTA_EXCEEDED"))).toBe("failed");
    expect(fcmOutcome(503, "<html>unavailable</html>")).toBe("failed");
    expect(fcmOutcome(401, "")).toBe("failed");
  });

  it("Apple: sent, gone, a token of the other service (asked again there), or a failure", () => {
    expect(apnsOutcome(200, "")).toBe("sent");
    expect(apnsOutcome(410, JSON.stringify({ reason: "Unregistered" }))).toBe("gone");
    expect(apnsOutcome(400, JSON.stringify({ reason: "DeviceTokenNotForTopic" }))).toBe("gone");
    expect(apnsOutcome(400, JSON.stringify({ reason: "BadDeviceToken" }))).toBe("bad-token");
    expect(apnsOutcome(403, JSON.stringify({ reason: "InvalidProviderToken" }))).toBe("failed");
    expect(apnsOutcome(429, JSON.stringify({ reason: "TooManyRequests" }))).toBe("failed");
    expect(apnsOutcome(500, "not json")).toBe("failed");
  });
});

describe("the app's device as the server takes it", () => {
  it("takes each platform's own token, an iPhone's in small letters, and refuses anything else", () => {
    expect(nativeDeviceInput.parse({ platform: "android", token: FCM_TOKEN, device: " App · Android " })).toEqual({
      platform: "android",
      token: FCM_TOKEN,
      device: "App · Android",
    });
    expect(nativeDeviceInput.parse({ platform: "ios", token: "AB".repeat(32) })).toEqual({ platform: "ios", token: "ab".repeat(32), device: "" });
    for (const bad of [
      { platform: "ios", token: FCM_TOKEN },
      { platform: "android", token: "short" },
      { platform: "android", token: `${FCM_TOKEN}<script>` },
      { platform: "web", token: APNS_TOKEN },
      { platform: "ios", token: APNS_TOKEN, device: "x".repeat(61) },
    ]) {
      expect(nativeDeviceInput.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it("names the app's devices as the app, on their phone, apart from a browser on the same phone", () => {
    expect(appDeviceName("ios")).toBe("App · iOS");
    expect(appDeviceName("android")).toBe("App · Android");
    expect(deviceName("Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Mobile Safari/537.36")).toBe("Chrome · Android");
  });
});
