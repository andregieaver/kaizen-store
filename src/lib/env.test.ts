import { describe, expect, it } from "vitest";

import { avatarEnv, publicEnv, recommandEnv, sendcloudPartnerId, serverEnv, speechEnv } from "./env";

describe("publicEnv", () => {
  it("returns the Supabase settings when both are present", () => {
    const env = publicEnv({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
    });
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe("https://example.supabase.co");
  });

  it("names every missing or malformed variable", () => {
    expect(() =>
      publicEnv({ NEXT_PUBLIC_SUPABASE_URL: "not a url" }),
    ).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/,
    );
  });

  it("names only the key when only the key is missing", () => {
    expect(() => publicEnv({ NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co" })).toThrow(
      "Invalid or missing environment: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    );
  });
});

describe("serverEnv", () => {
  it("accepts a Postgres connection string", () => {
    expect(
      serverEnv({ DATABASE_URL: "postgresql://user:pw@host:6543/postgres" })
        .DATABASE_URL,
    ).toContain("host:6543");
  });

  it("names a missing DATABASE_URL", () => {
    expect(() => serverEnv({})).toThrow(/DATABASE_URL/);
  });
});

describe("sendcloudPartnerId (D483)", () => {
  it("is null until Sendcloud has given Kaizena Flow its partner id, then that UUID", () => {
    expect(sendcloudPartnerId({})).toBeNull();
    expect(sendcloudPartnerId({ SENDCLOUD_PARTNER_ID: " " })).toBeNull();
    expect(sendcloudPartnerId({ SENDCLOUD_PARTNER_ID: " 0F0F0F0F-0000-4000-8000-000000000000 " })).toBe("0F0F0F0F-0000-4000-8000-000000000000");
    expect(() => sendcloudPartnerId({ SENDCLOUD_PARTNER_ID: "flow" })).toThrow(/partner UUID/);
  });
});

describe("speechEnv (D1001)", () => {
  it("is null without a key, and reads lessons aloud in the EU region given (North Europe unless set)", () => {
    expect(speechEnv({})).toBeNull();
    expect(speechEnv({ AZURE_SPEECH_KEY: " " })).toBeNull();
    expect(speechEnv({ AZURE_SPEECH_KEY: "k" })).toEqual({ key: "k", region: "northeurope", url: "https://northeurope.tts.speech.microsoft.com/cognitiveservices/v1" });
    expect(speechEnv({ AZURE_SPEECH_KEY: "k", AZURE_SPEECH_REGION: "SwedenCentral" })?.url).toBe("https://swedencentral.tts.speech.microsoft.com/cognitiveservices/v1");
  });

  it("refuses a region outside the EU and the EEA, and a stand-in anywhere but this machine", () => {
    expect(() => speechEnv({ AZURE_SPEECH_KEY: "k", AZURE_SPEECH_REGION: "eastus" })).toThrow(/AZURE_SPEECH_REGION/);
    expect(speechEnv({ AZURE_SPEECH_KEY: "k", SPEECH_TEST_URL: "http://127.0.0.1:3914/speak" })?.url).toBe("http://127.0.0.1:3914/speak");
    expect(() => speechEnv({ AZURE_SPEECH_KEY: "k", SPEECH_TEST_URL: "https://speech.example.com/" })).toThrow(/this machine/);
    expect(() => speechEnv({ AZURE_SPEECH_KEY: "k", SPEECH_TEST_URL: "http://10.0.0.1/" })).toThrow(/this machine/);
  });
});

describe("recommandEnv (D1042)", () => {
  it("is null without both the key's id and its secret, and talks to Recommand, or to a stand-in on this machine only", () => {
    expect(recommandEnv({})).toBeNull();
    expect(recommandEnv({ RECOMMAND_API_KEY_ID: "key_1" })).toBeNull();
    expect(recommandEnv({ RECOMMAND_API_KEY_ID: " ", RECOMMAND_API_SECRET: "s" })).toBeNull();
    expect(recommandEnv({ RECOMMAND_API_KEY_ID: " key_1 ", RECOMMAND_API_SECRET: " s " })).toEqual({ keyId: "key_1", secret: "s", url: "https://app.recommand.eu" });
    expect(recommandEnv({ RECOMMAND_API_KEY_ID: "key_1", RECOMMAND_API_SECRET: "s", RECOMMAND_TEST_URL: "http://127.0.0.1:3915/x" })?.url).toBe("http://127.0.0.1:3915");
    expect(() => recommandEnv({ RECOMMAND_API_KEY_ID: "key_1", RECOMMAND_API_SECRET: "s", RECOMMAND_TEST_URL: "https://recommand.example.com/" })).toThrow(/this machine/);
  });
});

describe("avatarEnv (D1004)", () => {
  it("makes presenter video with the speech key, only in a region that makes it, and at the stand-in on this machine", () => {
    expect(avatarEnv({})).toBeNull();
    expect(avatarEnv({ AZURE_SPEECH_KEY: "k" })).toEqual({ key: "k", region: "northeurope", base: "https://northeurope.api.cognitive.microsoft.com" });
    expect(avatarEnv({ AZURE_SPEECH_KEY: "k", AZURE_SPEECH_REGION: "westeurope" })?.base).toBe("https://westeurope.api.cognitive.microsoft.com");
    expect(avatarEnv({ AZURE_SPEECH_KEY: "k", AZURE_SPEECH_REGION: "norwayeast" })).toBeNull();
    expect(avatarEnv({ AZURE_SPEECH_KEY: "k", SPEECH_TEST_URL: "http://127.0.0.1:3914/speak" })?.base).toBe("http://127.0.0.1:3914");
    expect(() => avatarEnv({ AZURE_SPEECH_KEY: "k", SPEECH_TEST_URL: "https://avatar.example.com/" })).toThrow(/this machine/);
  });
});
