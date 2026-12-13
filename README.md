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
3. Set the deployed API address for builds (it is baked into the app): `eas env:create --name EXPO_PUBLIC_API_URL --value https://<your-api-host> --environment preview`
4. `eas build --platform android --profile preview` produces an installable APK.

`eas.json` already has a `preview` profile (APK) and a `production` profile. The app identifier `com.bv2124.sah` is set in `app.json`; change it before publishing to a store, because it cannot change afterwards.

## Notes

- Screens live in `src/app` (Expo Router); everything else is in `src/`.
- Never commit `.env`. Only `.env.example` is committed.
- The app must keep running in Expo Go: no libraries that need a custom development build.
