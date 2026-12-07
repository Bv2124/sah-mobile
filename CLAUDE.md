# mobile/ – S@H app (clients, technicians, trainees)

This Expo project already exists. **Never run create-expo-app or re-initialise it.** Read package.json for the Expo SDK version and use the APIs documented for that version.

## Stack
Expo (managed) · Expo Router · TypeScript strict · TanStack Query · react-hook-form + zod · date-fns + date-fns-tz · expo-secure-store · expo-sqlite (async API) · @react-native-community/netinfo · expo-location · react-native-webview (Leaflet + OpenStreetMap maps, Razorpay Checkout) · @react-native-community/datetimepicker · expo-crypto (uuid) · socket.io-client · @expo/vector-icons.

It must keep running in **Expo Go**. Don't add libraries that need a custom development build (no react-native-maps with API keys, no react-native-razorpay, no background location, no push notifications) unless a phase says so.

Install Expo libraries with `npx expo install <package>`; everything else with `npm install`.

## Structure

Each role has its own top-level folder (real URL segment) so routes never clash: `/client/...`, `/technician/...`, `/trainee/...`. Inside each, a Stack holds a `(tabs)` group plus the service screens.

```
mobile/
├── app/                              # Expo Router – screens only; keep them thin
│   ├── _layout.tsx                   # root Stack + providers (QueryClient, Auth, Socket) + auth gate
│   ├── index.tsx                     # redirect by role
│   ├── notifications.tsx
│   ├── (auth)/  _layout.tsx · login.tsx · register.tsx
│   ├── client/
│   │   ├── _layout.tsx               # Stack
│   │   ├── (tabs)/  _layout.tsx (Home, Book, Payments, Profile) · index.tsx · book.tsx · payments.tsx · profile.tsx
│   │   └── service/[id]/  index.tsx · track.tsx · chat.tsx · review.tsx · pay.tsx
│   ├── technician/
│   │   ├── _layout.tsx               # Stack
│   │   ├── (tabs)/  _layout.tsx (Today, Services, Payments, Profile) · index.tsx · services.tsx · payments.tsx · profile.tsx
│   │   └── service/[id]/  index.tsx · pre-check.tsx · post-check.tsx · chat.tsx
│   └── trainee/
│       ├── _layout.tsx               # Stack
│       ├── (tabs)/  _layout.tsx (Training, Services, Profile) · index.tsx · services.tsx · profile.tsx
│       └── service/[id]/  index.tsx · pre-check.tsx · post-check.tsx · chat.tsx
├── src/
│   ├── api/                          # client.ts (fetch wrapper) + one file per area: auth, meta, services, requests,
│   │                                 # checklists, reviews, training, payments, notifications, chat
│   ├── auth/                         # AuthProvider.tsx · tokenStore.ts
│   ├── offline/                      # db.ts · cache.ts · outbox.ts · sync.ts
│   ├── realtime/                     # socket.ts · SocketProvider.tsx
│   ├── components/
│   │   ├── ui/                       # Screen, Text, Button, TextField, Card, Badge, StatusChip, EmptyState, ErrorState, Loading
│   │   ├── service/                  # ServiceCard, StepTracker, ChecklistForm, ActionBar, RequestSheet, PeopleCard – shared by all roles
│   │   ├── LeafletMap.tsx
│   │   ├── ChatThread.tsx
│   │   ├── RatingInput.tsx
│   │   └── ProfileView.tsx
│   ├── hooks/                        # TanStack Query hooks: useMeta, useServices, useService, …
│   ├── constants/theme.ts
│   ├── types/api.ts                  # types matching docs/API.md
│   └── utils/                        # time.ts · money.ts
├── .env.example                      # EXPO_PUBLIC_API_URL
└── CLAUDE.md
```

Technician and trainee service screens are thin wrappers around the shared components in `src/components/service/` – never duplicate logic between role folders.

## Rules
- The API base URL comes from `EXPO_PUBLIC_API_URL` (the API's root, e.g. `http://192.168.1.10:4000`; add `/api` in client.ts). On a phone it must be the computer's LAN IP, not localhost.
- Access token in memory only; refresh token in expo-secure-store. On 401, refresh once and retry; if refresh fails, sign out. Never log tokens.
- All server data goes through TanStack Query hooks in `src/hooks/`; screens never call fetch directly.
- Show the API's error messages; use `allowedActions` from the API to decide which buttons to show. Don't re-implement business rules, except the small offline guards in `src/offline/`.
- Accessibility: touch targets ≥ 44 px, text ≥ 14 px, `accessibilityLabel` on icon-only buttons, status always shown in words.
- Every list and screen has loading, empty and error states (with Retry).
- Dates and times are shown in Asia/Kolkata, e.g. "Tue 9 Dec, 14:00–16:00".

## Checks
npx tsc --noEmit · npx expo-doctor · npx expo start (open in Expo Go)
