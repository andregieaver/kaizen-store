import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";

/**
 * The phone app's push token (D919), loaded with `import()` by `PushSettings` inside the app only, so a browser fetches none of it. The
 * phone's own push service gives the token (Firebase's on Android, Apple's on iPhone) once the person allows notifications; the server
 * keeps it per store (`saveAppDevice()`).
 */
export type AppToken = { platform: "android" | "ios"; token: string };

/**
 * This phone's token: asking the person first when `ask` (a press of *Turn on*), else only if they allowed it before (drawing the page).
 * `denied` when they said no, now or in the phone's settings; null when not asked and not allowed, or not in the app.
 */
export async function appPushToken(ask: boolean): Promise<AppToken | "denied" | null> {
  const platform = Capacitor.getPlatform();
  if (platform !== "android" && platform !== "ios") return null;
  let permission = (await PushNotifications.checkPermissions()).receive;
  if (permission !== "granted") {
    if (!ask) return null;
    if (permission === "denied") return "denied";
    permission = (await PushNotifications.requestPermissions()).receive;
    if (permission !== "granted") return "denied";
  }
  return { platform, token: await register() };
}

/** Registers with the phone's push service and waits for its token (the same each time, until the service replaces it). */
async function register(): Promise<string> {
  const handles: PluginListenerHandle[] = [];
  try {
    return await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("The phone gave no push token.")), 15_000);
      void (async () => {
        handles.push(
          await PushNotifications.addListener("registration", ({ value }) => {
            clearTimeout(timer);
            resolve(value);
          }),
          await PushNotifications.addListener("registrationError", ({ error }) => {
            clearTimeout(timer);
            reject(new Error(error));
          }),
        );
        await PushNotifications.register();
      })().catch((error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      });
    });
  } finally {
    for (const handle of handles) void handle.remove();
  }
}
