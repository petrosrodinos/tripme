# Native apps (iOS / Android) and agency-branded store apps

The native apps wrap the same React app (`app/`) with Capacitor 8 (spec §12.3). This guide covers building them, push setup and an agency's own store app (spec §12.9).

## What the native apps add

- **Background location sharing.**
  - A traveller turns on "Keep sharing when the app is closed" in a group. It's off by default, and an explanation shows before the OS asks for permission.
  - The phone keeps sending its position, at most every 30 s and after moving 50 m, while the app is closed or the screen is off.
  - Android shows a persistent notification and iOS shows the blue location indicator.
  - It stops by itself when the API reports that nobody receives the position (sharing or the trip ended), or when permission is refused.
  - Drift alerts and missed-meeting-point checks work with the phone in a pocket.
  - Code: `app/src/features/native/background-location.ts` and `use-native-app.ts`, plus `pages/groups/components/background-sharing-card.tsx`.
- **Push through FCM.**
  - The phone registers its FCM token (`POST /notifications/devices`) on sign-in and removes it on sign-out.
  - The API stores the token as a push subscription (`platform` android or ios), so every existing notification reaches it with no change to the senders: alerts, announcements, invites, meeting points and rain alerts.
  - Tapping a notification opens its screen.
- **App links.** `https://<app host>/…` links open the app at the same path.
- **Agency branding.** An agency's build shows its name, icon, splash and colour, and the web app inside uses the agency's branding (`VITE_BRAND_HOST`).

## Requirements

| | Android | iOS |
|---|---|---|
| Build machine | Any (Android Studio, or its bundled JDK + Android SDK) | A Mac with Xcode 16+ |
| Push | `android/app/google-services.json` from the Firebase project | Firebase iOS app + APNs key uploaded in Firebase; `GoogleService-Info.plist` added to the Xcode project; Push Notifications capability |
| Store | Google Play developer account, upload key | Apple Developer Program, signing team, App Store Connect app |

The Capacitor 8 CLI needs Node 22 or later.

**API environment.** Set `FIREBASE_SERVICE_ACCOUNT` in the API env to the Firebase service account JSON, raw or base64. Without it, native push is off; the device endpoints still work, and `GET /notifications/config` returns `native_enabled: false`. The API allows the app origins `capacitor://localhost` (iOS) and `https://localhost` (Android).

## Build TripMe

```bash
cd app
npm run native:sync          # vite build + cap sync (both platforms)
npm run native:android       # opens Android Studio
npm run native:ios           # opens Xcode (Mac)
# Android debug APK without Android Studio's UI:
cd android && JAVA_HOME="<Android Studio>/jbr" ./gradlew assembleDebug
```

Set `VITE_API_URL` in `app/.env` to the production API before a release build. The WebView calls it from the origins above.

## Build an agency's own app

1. In the agency console, under **Settings**, set the custom domain, name, colour and logo.
2. Run:

   ```bash
   cd app
   npm run native:brand -- --host trips.acme.com --app-id com.acme.trips --api https://api.example.com
   ```

   This:
   - reads the public branding for that domain;
   - writes `native-brand.json`, which `capacitor.config.ts` and `android/app/build.gradle` read for the app ID, name and app-link host;
   - sets the iOS bundle ID and display name;
   - builds with `VITE_BRAND_HOST`, then runs `cap sync`;
   - generates icons and splash screens from the agency's 1024 px icon and colour.
3. Add the agency's own Firebase config files (step 3 of Requirements), then sign and build the release under the agency's store accounts, or yours if you publish for them.
4. Back to TripMe: `npm run native:brand -- --clear`.

## App links

- **Android:** host `/.well-known/assetlinks.json` on the app's domain, with the app ID and the signing certificate's SHA-256.
- **iOS:** host `/.well-known/apple-app-site-association` and add the Associated Domains capability (`applinks:<host>`).

Until these files are hosted, links open in the browser as before.

## Store review notes

- **Background location.** Both stores need a justification: "Travellers on organised group trips can share their position with their tour guide while the app is closed, for safety (drift and missed-meeting alerts). Off by default, turned on per device, and it stops when the trip ends."
- **Google Play** also needs the foreground-service-location declaration and a short video.
