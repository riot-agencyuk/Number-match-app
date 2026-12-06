# Getting Tenfold onto test phones

The game lives in `index.html`, `core.js` and `app.js`. The `android/` and `ios/` folders are the phone apps
that wrap it (made with Capacitor). After changing the game, run `npm run sync` to copy it into both apps.

App name: **Tenfold** · App ID: `com.tenfoldgame.worldtour`
(Change the ID in `capacitor.config.json`, `android/app/build.gradle` and in Xcode *before* your first
store upload if you want a different one. It can never change after that.)

---

## Android

### A. Quick test on your own phone (free, no Google account needed)
1. On GitHub open the repository → **Actions** → **Android build** → the latest green run.
2. Under **Artifacts**, download **tenfold-test-apk** and unzip it.
3. Send `app-debug.apk` to your Android phone and open it. Allow "install unknown apps" when asked.

### B. Google Play testing (needed before the public store)
1. Create a Google Play developer account (one-off US$25): https://play.google.com/console
2. Create your upload key once, on any computer with Java:
   ```
   keytool -genkey -v -keystore tenfold-upload.keystore -alias tenfold -keyalg RSA -keysize 2048 -validity 10000
   ```
   **Keep this file and its passwords safe. Never commit it.** If you lose it you need Google support to reset it.
3. In GitHub → repository **Settings → Secrets and variables → Actions**, add:
   - `ANDROID_KEYSTORE_BASE64` – the keystore as text (`base64 -w0 tenfold-upload.keystore` on Linux/Mac)
   - `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`tenfold`), `ANDROID_KEY_PASSWORD`
4. Push any change (or run the workflow from the Actions tab). The run now also produces
   **tenfold-google-play-aab** → `app-release.aab`.
5. In Play Console: create the app → **Testing → Closed testing** → create a release → upload the `.aab`.
   Add your testers' Gmail addresses and send them the opt-in link.
6. New personal accounts must run a closed test with **at least 12 testers for 14 days in a row**
   before you can apply for production.

---

## iPhone (needs a Mac)

1. Join the Apple Developer Program (US$99/year): https://developer.apple.com/programs/
2. On the Mac install **Xcode** (App Store) and **Node.js 24** (https://nodejs.org).
3. Get the code and open the iPhone project:
   ```
   git clone <this repository>
   cd Number-match-app
   npm install
   npm run ios        # copies the game in and opens Xcode
   ```
4. In Xcode select **App** (left) → **Signing & Capabilities** → choose your Team. Check the Bundle Identifier.
5. Test on your own iPhone: plug it in, pick it at the top, press ▶ (Run).
6. For TestFlight: top bar device = **Any iOS Device** → **Product → Archive** → **Distribute App** →
   **App Store Connect** → Upload.
7. In App Store Connect (https://appstoreconnect.apple.com) → your app → **TestFlight**:
   - *Internal testers* (up to 100 people on your team) can install straight away.
   - *External testers* (up to 10,000, by email or public link) need a quick Apple beta review first.
   Testers install the free **TestFlight** app and accept your invite.

---

## Both stores will ask for
- A **privacy policy link**: `privacy-policy.html` in this repository. Put it online (e.g. GitHub Pages) and use that link.
- **Data safety / privacy answers**: the app collects no data. Progress stays on the phone.
- Screenshots, a short description and an age rating. If you later add ads, update the policy and the answers.

## Useful commands
| Command | What it does |
|---|---|
| `npm run sync` | Copy the latest game into both phone apps |
| `npm run android` | Sync and open Android Studio |
| `npm run ios` | Sync and open Xcode (Mac only) |
| `npm run simulate` | Bot plays every level to check difficulty |
| `node tools/make-assets.js` then `npx capacitor-assets generate` | Rebuild icons and splash screens |
