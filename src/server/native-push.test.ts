import { generateKeyPairSync, verify } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import { nativePushEnv } from "@/lib/env";

vi.mock("server-only", () => ({}));

const { apnsToken, googleAssertion, nativePushPlatforms, realNativeSender } = await import("./native-push");

const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
const ec = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const RSA_PEM = rsa.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const EC_PEM = ec.privateKey.export({ type: "pkcs8", format: "pem" }).toString();

const ACCOUNT = { projectId: "kaizena-flow", clientEmail: "push@kaizena-flow.iam.gserviceaccount.com", privateKey: RSA_PEM };
const SERVICE_JSON = JSON.stringify({ type: "service_account", project_id: "kaizena-flow", client_email: ACCOUNT.clientEmail, private_key: RSA_PEM });

const part = (token: string, i: number) => JSON.parse(Buffer.from(token.split(".")[i], "base64url").toString("utf8")) as Record<string, unknown>;

describe("the signed tokens the push services take (D919)", () => {
  it("Google: an RS256 assertion for the messaging scope, an hour long, that the service account's key verifies", () => {
    const token = googleAssertion(ACCOUNT, 1_800_000_000);
    expect(part(token, 0)).toEqual({ alg: "RS256", typ: "JWT" });
    expect(part(token, 1)).toEqual({
      iss: ACCOUNT.clientEmail,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: 1_800_000_000,
      exp: 1_800_003_600,
    });
    const [header, claims, signature] = token.split(".");
    expect(verify("RSA-SHA256", Buffer.from(`${header}.${claims}`), rsa.publicKey, Buffer.from(signature, "base64url"))).toBe(true);
  });

  it("Apple: an ES256 provider token naming the key and the team, its signature as r and s (64 bytes), not DER", () => {
    const token = apnsToken({ key: EC_PEM, keyId: "ABC123DEFG", teamId: "TEAM123456" }, 1_800_000_000);
    expect(part(token, 0)).toEqual({ alg: "ES256", kid: "ABC123DEFG" });
    expect(part(token, 1)).toEqual({ iss: "TEAM123456", iat: 1_800_000_000 });
    const [header, claims, signature] = token.split(".");
    const raw = Buffer.from(signature, "base64url");
    expect(raw).toHaveLength(64);
    expect(verify("sha256", Buffer.from(`${header}.${claims}`), { key: ec.publicKey, dsaEncoding: "ieee-p1363" }, raw)).toBe(true);
  });
});

describe("the push settings", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("read Firebase's service account and Apple's key, each platform on its own, `\\n` standing for a line break", () => {
    expect(nativePushEnv({})).toEqual({ fcm: null, apns: null });
    const both = nativePushEnv({
      FIREBASE_SERVICE_ACCOUNT_JSON: SERVICE_JSON.replaceAll("\\n", "\\\\n"),
      APNS_KEY: EC_PEM.replaceAll("\n", "\\n"),
      APNS_KEY_ID: "abc123defg",
      APPLE_TEAM_ID: "team123456",
    });
    expect(both.fcm).toEqual({ projectId: "kaizena-flow", clientEmail: ACCOUNT.clientEmail, privateKey: RSA_PEM });
    expect(both.apns).toEqual({ key: EC_PEM.trim(), keyId: "ABC123DEFG", teamId: "TEAM123456" });
    // Apple's key without its id or the team is no setting at all, not half of one.
    expect(nativePushEnv({ APNS_KEY: EC_PEM, APPLE_TEAM_ID: "TEAM123456" }).apns).toBeNull();
  });

  it("refuse what is not a service account or a key", () => {
    expect(() => nativePushEnv({ FIREBASE_SERVICE_ACCOUNT_JSON: "{not json" })).toThrow(/whole JSON/);
    expect(() => nativePushEnv({ FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({ project_id: "kaizena-flow" }) })).toThrow(/service account email/);
    expect(() => nativePushEnv({ APNS_KEY: "secret", APNS_KEY_ID: "ABC123DEFG", APPLE_TEAM_ID: "TEAM123456" })).toThrow(/\.p8/);
    expect(() => nativePushEnv({ APNS_KEY: EC_PEM, APNS_KEY_ID: "ABC", APPLE_TEAM_ID: "TEAM123456" })).toThrow(/APNS_KEY_ID/);
  });

  it("offer only the platforms that are set up, and send nothing to one that is not", async () => {
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT_JSON", "");
    vi.stubEnv("APNS_KEY", "");
    expect(nativePushPlatforms()).toEqual([]);
    const payload = { title: "t", body: "b", url: "https://kaizenaflow.com/admin", tag: "x" };
    expect(await realNativeSender({ platform: "android", token: "t".repeat(40) }, payload, 60)).toBe("off");
    expect(await realNativeSender({ platform: "ios", token: "a".repeat(64) }, payload, 60)).toBe("off");
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT_JSON", SERVICE_JSON);
    expect(nativePushPlatforms()).toEqual(["android"]);
    vi.stubEnv("APNS_KEY", EC_PEM);
    vi.stubEnv("APNS_KEY_ID", "ABC123DEFG");
    vi.stubEnv("APPLE_TEAM_ID", "TEAM123456");
    expect(nativePushPlatforms()).toEqual(["android", "ios"]);
    // Broken settings are off, never a throw to the page that asks.
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT_JSON", "{");
    expect(nativePushPlatforms()).toEqual([]);
  });
});
