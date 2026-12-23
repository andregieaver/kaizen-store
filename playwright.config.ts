import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 3000);
// The VIES stand-in's port (e2e/fixtures/vies-stub.mjs).
const viesPort = Number(process.env.VIES_STUB_PORT ?? 3911);
// The Stripe API's stand-in (e2e/fixtures/stripe-stub.mjs, bloat review step 1.7): the app's Stripe SDK is pointed at it, and no
// platform keys are given, so payments stay off unless a spec arranges a store that takes them (e2e/draft-pay.spec.ts relies on that).
const stripePort = Number(process.env.STRIPE_STUB_PORT ?? 3913);
// The money path (bloat review step 1.7, e2e/performance.spec.ts): a second `pnpm start` of the same build, the only server with Kaizena
// Flow's platform keys (dummy test-mode values, never real ones) and the Stripe stand-in, so a store's checkout reaches its payment step
// there while every other spec keeps a server without keys. Not in the hosts or signed-in jobs, which run no spec that uses it; the spec
// reads its address from E2E_MONEY_BASE and skips without it.
const moneyPort = Number(process.env.E2E_MONEY_PORT ?? 3001);
const money = !process.env.E2E_CUSTOM_HOSTS && !process.env.E2E_SIGNED_IN;
if (money) process.env.E2E_MONEY_BASE = `http://localhost:${moneyPort}`;
// The signed-in admin tests (e2e/signed-in/): only with E2E_SIGNED_IN, in a build whose NEXT_PUBLIC_SUPABASE_URL is the Auth
// stand-in (e2e/fixtures/auth-stub.mjs, CI's `signed-in` job). Without it they are not projects at all, so a plain run never
// tries to sign in.
const signedIn = Boolean(process.env.E2E_SIGNED_IN);
const authPort = Number(process.env.AUTH_STUB_PORT ?? 3912);
const chromium = {
  ...devices["Desktop Chrome"],
  // Lets sandboxes with a preinstalled Chromium skip the download.
  launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {},
};
// The key the server decrypts AI keys with; the chat test (e2e/chat.spec.ts) encrypts its store's with it.
process.env.SETTINGS_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");

// The signed-in specs that switch the store's Deals and Projects (and the Deals pilot) on and off for the one test store: run one at a time
// in a project of their own beside the rest, so one spec's afterAll never switches off what another is using (run 2046, run 2047, D910).
const SWITCHING_SPECS = ["signed-in/contracts.spec.ts", "signed-in/deals.spec.ts", "signed-in/projects.spec.ts"];

// The shopper's own path in Safari's engine as well (PSI UX-12): in CI, or locally with E2E_WEBKIT and WebKit installed.
const webkit = Boolean(process.env.CI || process.env.E2E_WEBKIT);
const WEBKIT_SPECS = ["store-pages.spec.ts", "search.spec.ts", "cookies.spec.ts", "withdrawal.spec.ts", "cart.spec.ts", "account.spec.ts", "products-page.spec.ts", "early-press.spec.ts"];
// WebKit reaches the server through HTTPS (e2e/fixtures/https-proxy.mjs): it refuses the production build's `Secure` cookies over http.
const httpsPort = Number(process.env.HTTPS_PROXY_PORT ?? 3443);

export default defineConfig({
  testDir: "./e2e",
  // The test database's stores start public (D339): the specs model open stores (e2e/global-setup.ts).
  globalSetup: "./e2e/global-setup.ts",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["json"]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "on-first-retry",
  },
  projects: [
    { name: "chromium", testIgnore: "signed-in/**", use: chromium },
    ...(webkit
      ? [{ name: "webkit", testMatch: WEBKIT_SPECS, testIgnore: "signed-in/**", use: { ...devices["Desktop Safari"], baseURL: `https://localhost:${httpsPort}`, ignoreHTTPSErrors: true } }]
      : []),
    ...(signedIn
      ? [
          // Signs the test people in through the real form and keeps their browser states (e2e/signed-in/auth.setup.ts).
          { name: "signed-in-setup", testMatch: "signed-in/auth.setup.ts", use: chromium },
          { name: "signed-in", testMatch: "signed-in/**/*.spec.ts", testIgnore: SWITCHING_SPECS, dependencies: ["signed-in-setup"], use: chromium },
          { name: "signed-in-switches", testMatch: SWITCHING_SPECS, workers: 1, dependencies: ["signed-in-setup"], use: chromium },
        ]
      : []),
  ],
  webServer: [
    ...(webkit
      ? [
          {
            command: "node e2e/fixtures/https-proxy.mjs",
            port: httpsPort,
            reuseExistingServer: !process.env.CI,
            env: { HTTPS_PROXY_PORT: String(httpsPort), PORT: String(port) },
          },
        ]
      : []),
    ...(signedIn
      ? [
          {
            command: "node e2e/fixtures/auth-stub.mjs",
            url: `http://127.0.0.1:${authPort}/__health`,
            reuseExistingServer: !process.env.CI,
            env: { AUTH_STUB_PORT: String(authPort) },
          },
        ]
      : []),
    {
      // A stand-in for VIES (e2e/vat-reverse-charge.spec.ts); the app below is pointed at it.
      command: `node e2e/fixtures/vies-stub.mjs`,
      url: `http://127.0.0.1:${viesPort}/__health`,
      reuseExistingServer: !process.env.CI,
      env: { VIES_STUB_PORT: String(viesPort) },
    },
    {
      // A stand-in for Stripe's API; the app below is pointed at it (never honoured on Vercel).
      command: "node e2e/fixtures/stripe-stub.mjs",
      url: `http://127.0.0.1:${stripePort}/__health`,
      reuseExistingServer: !process.env.CI,
      env: { STRIPE_STUB_PORT: String(stripePort) },
    },
    {
      command: `pnpm start --port ${port}`,
      url: `http://localhost:${port}`,
      reuseExistingServer: !process.env.CI,
      // The scheduler's routes answer to this in tests (e2e/cookie-scan.spec.ts); VIES and Stripe's API are stubs (never honoured on Vercel).
      env: {
        CRON_SECRET: process.env.CRON_SECRET ?? "e2e-cron-secret",
        SETTINGS_ENCRYPTION_KEY: process.env.SETTINGS_ENCRYPTION_KEY,
        VIES_TEST_URL: `http://127.0.0.1:${viesPort}/check-vat-number`,
        VIES_ALLOW_TEST_URL: "1",
        STRIPE_TEST_URL: `http://127.0.0.1:${stripePort}`,
        STRIPE_ALLOW_TEST_URL: "1",
        // A photoreal showroom's light (e2e/signed-in/showroom-photo.spec.ts): there is a tracer as far as the pages know, and never one that is
        // called, since this server holds no key to sign it an address with; the works' shapes are read from this machine's own pictures.
        ...(signedIn ? { SHOWROOM_LIGHT_URL: "https://stand-in--light.modal.run", REPLICATE_ALLOW_PRIVATE: "1" } : {}),
      },
    },
    ...(money
      ? [
          {
            // The same build again, with platform keys in Stripe's test shape and the stand-in: only the money path's describe asks it.
            command: `pnpm start --port ${moneyPort}`,
            url: `http://localhost:${moneyPort}`,
            reuseExistingServer: !process.env.CI,
            env: {
              CRON_SECRET: process.env.CRON_SECRET ?? "e2e-cron-secret",
              SETTINGS_ENCRYPTION_KEY: process.env.SETTINGS_ENCRYPTION_KEY,
              VIES_TEST_URL: `http://127.0.0.1:${viesPort}/check-vat-number`,
              VIES_ALLOW_TEST_URL: "1",
              STRIPE_TEST_URL: `http://127.0.0.1:${stripePort}`,
              STRIPE_ALLOW_TEST_URL: "1",
              STRIPE_SECRET_KEY_TEST: "sk_test_e2e_stand_in_not_a_key",
              STRIPE_PUBLISHABLE_KEY_TEST: "pk_test_e2e_stand_in_not_a_key",
            },
          },
        ]
      : []),
  ],
});
