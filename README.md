# S@H mobile app

Expo (React Native) app for clients, technicians and trainees. Talks only to the S@H API (`sah-api`).

## Run it

```bash
npm install
cp .env.example .env     # then put your computer's LAN IP in EXPO_PUBLIC_API_URL
npx expo start           # scan the QR code with Expo Go
```

The phone and computer must be on the same Wi-Fi, and the API must be running (`npm run dev` in `sah-api`).
In development, if `EXPO_PUBLIC_API_URL` is left out, the app falls back to the computer that runs Metro on port 4000.

## Checks

```bash
npm run typecheck        # tsc --noEmit
npx expo-doctor          # dependency and config check
npx expo export --platform android   # proves the app bundles
```

The same checks run on every push in GitHub Actions (`.github/workflows/ci.yml`).

## Deploying later (Android APK)

1. `npm install -g eas-cli` and `eas login` (a free Expo account is enough).
2. `eas init` once, to link the project.
3. Set the deployed API address for each build profile. It is baked into the app, so it must not be a secret.
   Either edit the `env.EXPO_PUBLIC_API_URL` placeholder of the profile in `eas.json` (`development`, `preview`,
   `production`: they all say `https://CHANGE-ME…`), or override it with
   `eas env:create --name EXPO_PUBLIC_API_URL --value https://<your-api-host> --environment preview`.
   Give the API's root, without `/api` (the app adds it).
4. `eas build --platform android --profile preview` produces an installable APK.

**Release builds only talk to https.** `src/api/baseUrl.ts` refuses a plain `http://` address, a missing one and the
`CHANGE-ME` placeholder in any build that is not running under Metro, and the app then shows "Can't reach S@H right now"
(the developer-facing reason is written to the device log). Local development (Expo Go) may still use `http://` and the
LAN address from `.env`.

`eas.json` has a `development`, a `preview` (APK) and a `production` profile, each with its own `channel` (used by EAS
Update, which is not installed yet – add `expo-updates` with `npx expo install expo-updates` when you want over-the-air
updates). The app identifier `com.bv2124.sah` is set in `app.json`; change it before publishing to a store, because it
cannot change afterwards.

Store submission still needs (not done here): app icon/screenshots and store listing, a privacy policy URL and the
store's data-safety / privacy-label answers (location, account details), Android signing credentials, an Apple team,
and a decision on push notifications and crash reporting.

## Notes

- Screens live in `src/app` (Expo Router); everything else is in `src/`.
- Never commit `.env`. Only `.env.example` is committed.
- The app must keep running in Expo Go: no libraries that need a custom development build.
