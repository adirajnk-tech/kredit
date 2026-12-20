# KREDIT app (Android, iOS, web)

One TypeScript codebase built with [Expo](https://expo.dev) (SDK 58, React Native 0.88, Expo Router). It runs as an Android app, an iOS app and a website.

## Run it on your computer

```bash
pnpm install                          # once, from the repository root
pnpm --filter @kredit/mobile web      # opens http://localhost:8081
```

With no API configured the app runs in **demo mode**: sample workers and jobs in North Goa, a yellow "DEMO" banner, and the other person (customer or worker) is played automatically so you can walk through every flow alone. Nothing leaves the browser.

To use the real API, start it (`pnpm dev` from the root, see [local development](../../docs/operations/local-development.md)) and run:

```bash
EXPO_PUBLIC_API_URL=http://localhost:3000 pnpm --filter @kredit/mobile web
```

On a phone, install **Expo Go** and run `pnpm --filter @kredit/mobile start`, then scan the QR code.

## Structure

```
src/
├── app/                 screens (Expo Router: one file per route)
│   ├── welcome, sign-in, onboarding, worker-setup
│   ├── (tabs)/          home (hire | work), jobs, karma, events, me
│   ├── task/            new, [id] (the whole job lifecycle), chat
│   ├── event/           [id] (join, QR check-in, leader QR), new
│   ├── worker/[id]      public Karma card
│   ├── passport         Work Passport
│   └── admin/           fraud flags, disputes, user risk
├── api/                 KreditApi interface, HttpApi (real server), DemoApi (in-browser), types
├── auth/                phone sign-in provider (dev now, Firebase later)
├── design/              tokens (colour, type, spacing) and components (Button, Card, Field…)
├── components/          product components (KarmaRing, TaskCard, WorkerSuggestion, QrCode…)
├── domain/              Karma and matching rules mirrored from the server, for demo and explanations
├── lib/                 formatting (₹, India time), location, categories, device id
└── state/               session, toasts, data loading with focus refresh and polling
```

Screens depend only on the `KreditApi` interface, so the same screens work against the real server and in demo mode.

## Plug in later

| Feature | Today | To turn on |
|---|---|---|
| Live data | Demo mode | Deploy the API, then set `EXPO_PUBLIC_API_URL` (repository variable `KREDIT_API_URL` for the site and APK builds) |
| Phone OTP | Test sign-in (any 6 digits; server must allow `AUTH_DEV_LOGIN`) | Create a free Firebase project, add `@react-native-firebase/auth` or the Firebase web SDK, implement `PhoneAuthProvider` in `src/auth/provider.ts` |
| Push notifications | Server logs them | Set `PUSH_ENABLED=true` on the API; add `expo-notifications` and send the token at sign-in (`device.pushToken`) |
| Task photos | Server answers `uploads_disabled` | Configure Supabase Storage on the API; add `expo-image-picker` |

## Quality

```bash
pnpm --filter @kredit/mobile typecheck
pnpm --filter @kredit/mobile test        # domain rules, formatting, and the full demo job lifecycle
pnpm --filter @kredit/mobile build:web   # static web build in dist/
```

## Builds

- **Website**: `scripts/build-site.sh` puts the landing page at `/` and this app at `/app/`. The `Website` workflow publishes it to GitHub Pages.
- **Android APK**: the `Android APK` workflow builds a release APK on GitHub's free runners and attaches it to the latest GitHub release. No Play Store fee.
- **iOS**: use the web app (Add to Home Screen). A store build needs an Apple developer account.
