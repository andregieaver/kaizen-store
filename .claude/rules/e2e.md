---
paths:
 - "e2e/**"
 - "playwright*.config.ts"
---

# Browser tests: how-to

The admin as signed-in people see it is tested in `e2e/signed-in/` (D234): only with `E2E_SIGNED_IN=1`, in a build whose
`NEXT_PUBLIC_SUPABASE_URL` is the Auth stand-in `e2e/fixtures/auth-stub.mjs` (`http://127.0.0.1:3912`, any publishable key), as
CI's `signed-in` job does; `auth.setup.ts` signs an owner and a Read-only member in through the real form and keeps their browser
states (`test.use({ storageState: OWNER.state })`); a platform admin (`ADMIN`, D254) signs in through the real two-step page, the
stand-in checking a code from `e2e/fixtures/totp.mjs`.

The owner has two stores from the setup (`E2E_STORE` and `E2E_SECOND`), so the control center and the level switcher are theirs in
every spec; the Norwegian owner (`OWNER_NB`) has one store and nowhere else to go, so `/admin` is their store and their top bar has no
switcher (one store, one level, D938). Never give the Norwegian owner a second store, a workspace or a hosting.

Never add a bypass to the app's sign-in for a test: the stand-in is the only fake, and only it is told it is one.

The specs that switch the one test store's Deals and Projects on and off (`contracts`, `deals`, `projects`) run one at a time in the project
`signed-in-switches` beside the rest (`playwright.config.ts`); run them with `--project=signed-in-switches`, and add a spec
there when it switches a store feature another spec relies on.

CI runs Playwright's own headless shell, not the full Chrome a sandbox points `PLAYWRIGHT_CHROMIUM_PATH` at: to chase a flake only CI
shows, point it at the headless shell (`/opt/pw-browsers/chromium_headless_shell` in the cloud sandbox). That shell loses about one
beacon in ten sent while its page is replaced (`page.goto`); a test that waits for a beacon leaves by the page's own link, or hides the
tab (`hide()` in `e2e/heatmaps.spec.ts`: headless Chromium cannot hide one itself). Playwright never reports a request sent while its page
goes away (`page.on("request")` and CDP miss it), so a test that asserts nothing was sent hides the tab or follows a link, never leaves by
`page.goto` or `close()`: otherwise it passes whatever the page sends.

A press before React has taken a part over opens nothing. Parts that tests press as soon as the page shows name themselves on
`<html data-ready>` once they answer (`useReadyMark`, `src/components/admin/ready-mark.ts`: the account menu, the level switcher and the
builder); a test waits with `awake(page, part)` (`e2e/awake.ts`) and presses once, never presses in a loop until something opens. A part a
new test must press at once gets a name there the same way.
