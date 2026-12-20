# ADR 0010: The apps sign in through the website (PKCE handoff)

- Status: Accepted
- Date: 2026-12-20

## Context

KREDIT signs people in with Firebase (SMS code for workers, Google for hosts). The Firebase JS
SDK does phone sign-in only in a browser, because it needs reCAPTCHA. The native Firebase SDK
(`@react-native-firebase`) needs a `google-services.json` file and native build set-up, and the
Android app is built on GitHub runners at ₹0 and installed as an APK.

## Decision

- **Web app:** Firebase JS SDK in the page. Phone sign-in with invisible reCAPTCHA, plus Google.
- **Android and iPhone:** the app opens KREDIT's own website sign-in page (`/app/auth-bridge`) in
  the system browser with a PKCE challenge (RFC 7636, S256). After sign-in the page calls
  `POST /v1/auth/handoff` with the Firebase ID token and the challenge, and gets a one-time code
  valid for 2 minutes. The browser returns to `kredit://auth?code=…`. The app calls
  `POST /v1/auth/handoff/redeem` with the code and its verifier, and gets normal KREDIT tokens.
- The server stores only a hash of the code and the verified identity encrypted with
  `DATA_ENCRYPTION_KEY`, deletes the row when it is redeemed, and refuses expired codes.
- The page sends codes only to the `kredit://` scheme, so it cannot be used as an open redirect.

## Alternatives considered

- **`@react-native-firebase/auth`:** best native experience (automatic SMS reading), but needs
  native config files in the build and a different code path. Worth revisiting before a Play
  Store release.
- **Return the Firebase ID token in the link:** simpler, but another app registered for the
  same scheme could catch the token and sign in as the person. PKCE makes a caught code useless.

## Consequences

- One sign-in implementation (the website) serves the web app and the native apps.
- The website domain must be in Firebase → Authentication → Settings → Authorised domains.
- Sign-in on a phone briefly shows a browser tab. People see the KREDIT page and come straight
  back, which also reassures them that the page is genuine.
