import { expect, test } from "@playwright/test";

/**
 * The admin's look (D149, in the `meadow` scheme of D217), seen on its sign-in page, which needs no session: the document is marked as the
 * admin and carries the account's scheme, while the sign-in frame wears the ink of Kaizena Flow's own site whatever the scheme (D948,
 * `focus-ink.ts`): a focused field gets the focus ring, the main action lifts when pointed at, a form that is working says so, and the
 * storefront is untouched. Reduced motion stills it.
 */

const computed = (page: import("@playwright/test").Page, selector: string, property: string) =>
  page.locator(selector).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), property);

// Ink and Paper (docs/site-design.md 0.2): the page under the frame, and the main action with its words.
const INK = "rgb(12, 13, 18)";
const PAPER = "rgb(243, 242, 238)";

test("the admin is marked and has its brand colour, in light and in dark, and the sign-in page is ink in both", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/admin/sign-in");
  await expect(page.locator("html")).toHaveAttribute("data-admin", "");
  expect((await computed(page, "html", "--brand")).trim()).toBe("#3bd968");
  expect((await computed(page, "html", "--background")).trim()).toBe("#fff");
  expect(await computed(page, "body", "background-color")).toBe(INK);

  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  expect((await computed(page, "html", "--brand")).trim()).toBe("#3bd968");
  expect(await computed(page, "body", "background-color")).toBe(INK);
  await page.screenshot({ path: "test-results/admin-look-dark.png" });
});

test("a colour scheme kept in the browser is on the page before it is drawn, and an unknown one is ignored (D221)", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/admin/sign-in");
  await page.evaluate(() => localStorage.setItem("kaizen_admin_scheme", "indigo"));
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-admin-scheme", "indigo");
  expect((await computed(page, "html", "--brand")).trim()).toBe("#4f46e5");
  // The sign-in frame stays ink whatever the scheme (D948).
  const action = page.getByRole("button", { name: "Sign in", exact: true });
  expect(await action.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(PAPER);
  await page.emulateMedia({ colorScheme: "dark" });
  expect((await computed(page, "html", "--canvas")).trim()).toBe("#0b0e18");

  await page.evaluate(() => localStorage.setItem("kaizen_admin_scheme", "sepia"));
  await page.reload();
  await expect(page.locator("html")).not.toHaveAttribute("data-admin-scheme", /.*/);
  expect((await computed(page, "html", "--brand")).trim()).toBe("#3bd968");
});

test("a focused field gets the focus ring, and the main action lifts when pointed at", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await page.goto("/admin/sign-in");
  const email = page.getByLabel("Email");
  const before = await email.evaluate((el) => getComputedStyle(el).boxShadow);
  await email.focus();
  // The focus colour (ink's Indigo, #a6aeff) on the field's edge, and a soft ring around it.
  await expect.poll(() => email.evaluate((el) => getComputedStyle(el).borderColor)).toBe("rgb(166, 174, 255)");
  await expect.poll(() => email.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe("none");
  expect(before).toBe("none");

  // The main action (the page's `bg-foreground` button) is Paper with Ink's words, as the site's, and moves up a pixel when pointed at.
  const action = page.getByRole("button", { name: "Sign in", exact: true });
  expect(await action.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(PAPER);
  expect(await action.evaluate((el) => getComputedStyle(el).color)).toBe(INK);
  await action.hover();
  await expect.poll(() => action.evaluate((el) => getComputedStyle(el).transform)).not.toBe("none");
  await page.screenshot({ path: "test-results/admin-look-light.png" });
});

test("a field the browser judges wrong, once touched, turns red", async ({ page }) => {
  await page.goto("/admin/sign-in");
  const email = page.getByLabel("Email");
  await email.fill("not an email");
  await page.getByLabel("Password", { exact: true }).focus();
  await expect.poll(() => email.evaluate((el) => getComputedStyle(el).borderColor)).toBe("rgb(255, 138, 128)");
});

test("the bar along the top is there, and reduced motion stills the admin's animations", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/admin/sign-in");
  await expect(page.locator(".admin-progress")).toHaveCount(1);
  const durations = await page.locator("main > *").first().evaluate((el) => getComputedStyle(el).animationDuration);
  expect(parseFloat(durations)).toBeLessThan(0.01);
});

test("the storefront keeps its own look: no admin attribute, no admin colours", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).not.toHaveAttribute("data-admin", /.*/);
  // The admin's colour roles follow the site's own colours outside the admin (bloat review step 0.34): the brand role is the site's
  // accent, never an admin scheme's colour.
  const accent = (await computed(page, "html", "--accent")).trim();
  expect(accent).not.toBe("");
  expect((await computed(page, "html", "--brand")).trim()).toBe(accent);
});
