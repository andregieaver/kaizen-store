# The phone app (D908)

Kaizena Flow's app for iPhone and Android is a Capacitor shell that loads the admin from `https://kaizenaflow.com` and starts at
`/admin`. Everything a person sees is the deployed admin, so a web deploy reaches the app at once. A new build of the app is needed only
when the shell's own files change: `capacitor.config.ts`, `capacitor-www/`, `android/`, `ios/`, or a Capacitor package.

**Without an app store** (D920), as Kaizen Life is used: on an Android phone or a computer, open `kaizenaflow.com/admin` in Chrome or Edge
and choose *Install the app* in the account menu or on Your account (or the browser's own menu, Install app). It lands on the home
screen and among the apps, opens on its own, and gets notifications through Web Push (D361); once it is installed, neither offers it
again. On an iPhone: Safari, Share, Add to Home Screen. Nothing here is needed for that; the native app is for the two stores.

## Build it

```bash
pnpm install
pnpm cap:sync            # writes the config and plugins into android/ and ios/; CAPACITOR_SERVER_URL overrides the site
pnpm cap:open:android    # Android Studio, on any computer
pnpm cap:open:ios        # Xcode, on a Mac only
```

- **Android** is also built by GitHub Actions (`.github/workflows/mobile-build.yml`) on every push to `main` that touches the shell: a debug
  build to prove it compiles, or, once the signing secrets below are set, a signed bundle for Play, kept as the run's artifact. Its version
  code is the run number, so each upload is higher than the last.
- **iPhone** is compiled by the same workflow on a Mac (`macos-26`, Xcode 26), unsigned, as the App Store's build is without the
  signing: on a push that changes `ios/`, the Capacitor config, the workflow or a Capacitor package's version, and when run by hand
  (Actions → Mobile build → Run workflow). It fails when the Swift, the Xcode project or a package no longer builds, or when the target
  stops naming `App.entitlements` (push and the email links would silently stop); it warns when the committed `Package.swift` is not
  what `pnpm cap:sync` writes. The build for the stores is still made in Xcode on a Mac until Apple's keys are in the secrets: choose
  the team under Signing & Capabilities, add the **Associated Domains** capability (the project already names
  `applinks:kaizenaflow.com` in `App.entitlements`), set the version, then Product → Archive. The Swift packages are resolved from
  `node_modules`, so run `pnpm install` and `pnpm cap:sync ios` first.
- **Icons and splash screens** are drawn from the platform's icon. The sources are in `resources/` (`icon-only.png`, the adaptive icon's
  two layers, `splash.png`, `splash-dark.png`). For sharper icons, put a 1024 px master there and run
  `npx @capacitor/assets generate --ios --android --assetPath resources`, then sync.

## Set up once

1. **Supabase Auth** (project `ybsozesfuxuitoacntfo`) → Authentication → URL configuration → Redirect URLs: add
   `kaizenaflow://auth/callback**`. Without it, Sign in with Kaizen Life started in the app ends in the phone's browser.
2. **The Android signing key.** Make one and keep it safe (losing it means a new app on Play):
   `keytool -genkeypair -v -keystore release.keystore -alias kaizenaflow -keyalg RSA -keysize 4096 -validity 10000`.
   GitHub → Settings → Secrets: `ANDROID_KEYSTORE_BASE64` (`base64 -w0 release.keystore`), `ANDROID_KEYSTORE_PASSWORD`,
   `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Variables, optional: `ANDROID_VERSION_NAME`, `CAPACITOR_SERVER_URL`.
3. **The link files** (Vercel, production): `APPLE_TEAM_ID` (Apple Developer → Membership) and `ANDROID_APP_SHA256`, the SHA-256
   fingerprints of the upload key and of Google Play's app signing key (Play Console → Test and release → App integrity),
   comma-separated. Then `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` answer, and an email's sign-in link
   opens the app. Until then those links open in the browser, as now.
4. **Push to the app** (D919). Android: a Firebase project (console.firebase.google.com) with an Android app for
   `com.humanweb.kaizenaflow`; its `google-services.json` goes in the GitHub secret `GOOGLE_SERVICES_JSON` (CI writes it into the build), and
   a service account's key (Project settings → Service accounts → Generate new private key) in Vercel as `FIREBASE_SERVICE_ACCOUNT_JSON`,
   the whole file. iPhone: Apple Developer → Keys → a key with Apple Push Notifications service; its `.p8` text in Vercel as `APNS_KEY` and
   its id as `APNS_KEY_ID` (with `APPLE_TEAM_ID` from step 3), and in Xcode the **Push Notifications** capability. Without a platform's
   settings its phones are not offered notifications.
5. **The store records.** App Store Connect and Play Console, under the same accounts as Kaizen Life: bundle id and package
   `com.humanweb.kaizenaflow`, the privacy answers (the admin's data: account, store and orders; nothing for tracking), screenshots, and
   for review a sign-in to a demo store (an owner without two steps), since only store owners are let in.

## Check on a phone before a release

- Sign in with a password, and with the two-step code; sign out and in again.
- Ask for a sign-in link: once the link files answer, tapping it in the mail app opens the app signed in.
- Sign in with Kaizen Life: the phone's browser opens, and the app comes back signed in.
- Download a report or an export (Work → Reports → CSV, an activity export): the share sheet offers to save or send the file.
- Voice in the AI manager asks for the microphone once; a product photo can be taken or chosen.
- Turn on flight mode and open a freshly installed app: its own offline page; turn it off: the admin comes back by itself.
- Both (D946): open a few orders online, then flight mode: each order opens from its copy with the offline line at the top, and the
  offline page lists them under *Saved on this device* (on an iPhone, from the build that holds the app to its own domains).
- Android: Back goes back through the admin and leaves the app at its start. Both: the status bar is readable in light and dark.
- A link to another site (Stripe, a store's own domain) opens in the browser.
- Your account → Notifications on this device → Turn on for a store: the phone asks once; the device is listed as "App · iOS" or
  "App · Android". Pay a test order: the notification shows (also with the app open on an iPhone), and pressing it opens the order.

## Not yet

- **No plan purchase in the app** before App Store review: Apple's guideline 3.1.1 wants a digital plan sold in the app through in-app
  purchase, so the app shows the plan and no price, purchase or checkout (as Kaizen Life does). `isNativeAppAgent()` tells the pages.
- **Downloads that are no `<a download>`** (the capacity CSV's button, the orders export page, a form that answers with a file) open in
  the web view instead of the share sheet.
- **Order links in emails** open the browser; adding `/admin/` to the app links (`APP_LINK_PATHS` and both native projects) opens them
  in the app.

## Reading offline in the app (D946)

The admin keeps copies of recently opened pages for reading offline through its service worker. The iPhone's web view runs a service
worker only when the app is held to its own domains, so the app sets `ios.limitsNavigationsToAppBoundDomains` and `Info.plist` lists
them in `WKAppBoundDomains`: `kaizenaflow.com` and `localhost` (the offline page). A test build against another host
(`CAPACITOR_SERVER_URL`) adds that host to the list, or the app loads nothing; at most 10 hosts.

The first iPhone build with it (after `pnpm cap:sync`, in Xcode) is checked on a device before it goes to review, besides the list above:

- The Stripe payout and onboarding screens (Settings → Payments), which are frames from Stripe: they load and can be used.
- A store's preview frames in the website builder, and the email previews.
- Sign in with Kaizen Life, and a link to another site (it opens in Safari).
- Push: turning notifications on for a store, and a test order's notification.
- Open a few orders online, wait a few seconds on each, then flight mode: each order opens from its copy with the offline line at the
  top, and closing and opening the app shows *Saved on this device*.

If a frame from another site stops working, add its host to `WKAppBoundDomains` (it counts toward the 10), or take the limit off again
(both lines) and the iPhone app shows its own offline page as before; Safari's Add to Home Screen reads offline either way.

Android keeps Capacitor's `resolveServiceWorkerRequests` on: turned off, pages the worker answers would come without Capacitor's bridge
(push, app links, the share sheet). Capacitor follows a redirect itself there, so the worker drops a copy whose page comes back drawn for
no one.
