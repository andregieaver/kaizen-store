import { z } from "zod";

import { isPushEndpoint } from "./push";

const base64url = z.string().regex(/^[A-Za-z0-9_-]+={0,2}$/);

/** A browser's `PushSubscription.toJSON()` with the device's name the person gave. */
export const pushSubscriptionInput = z.object({
  endpoint: z.string().max(2000).refine(isPushEndpoint, "Not a push service's address."),
  keys: z.object({ p256dh: base64url.min(40).max(200), auth: base64url.min(8).max(64) }),
  device: z.string().trim().max(60).default(""),
});

/**
 * The phone app's device (D919): the token its push service gave it, by platform (Firebase's for Android: letters, digits, `-`, `_` and
 * `:`; Apple's for iPhone: hexadecimal, kept in small letters), with the device's name.
 */
export const nativeDeviceInput = z.discriminatedUnion("platform", [
  z.object({
    platform: z.literal("android"),
    token: z.string().regex(/^[A-Za-z0-9_:-]{32,4096}$/),
    device: z.string().trim().max(60).default(""),
  }),
  z.object({
    platform: z.literal("ios"),
    token: z
      .string()
      .regex(/^[0-9A-Fa-f]{64,200}$/)
      .transform((token) => token.toLowerCase()),
    device: z.string().trim().max(60).default(""),
  }),
]);
