# 0006. Firebase for sign-in, KREDIT-issued tokens for the API

- Status: Accepted
- Date: 2026-12-20

## Context

Workers sign in with phone OTP; customers may prefer Google. SMS OTP in India needs DLT registration and paid SMS. The pilot needs ₹0 and fast setup.

## Decision

- The app signs in with **Firebase Auth** (phone OTP and Google providers).
- The app sends the Firebase **ID token** once to `POST /v1/auth/sign-in`. The API verifies it with Google's public keys (no service account needed), then issues its own **15-minute access JWT** and a **rotating refresh token**.
- The identity provider sits behind the `IdentityVerifier` port. A development verifier accepts `dev:<phone>` and is refused in production by config validation.

## Alternatives considered

- **Supabase Auth phone OTP:** needs a paid SMS provider.
- **Self-built OTP:** needs an SMS provider, DLT templates and abuse protection.
- **Using Firebase tokens directly on every request:** ties every route to Firebase and makes roles and revocation harder.

## Consequences

- Switching provider (for example MSG91 OTP) means a new `IdentityVerifier` adapter.
- Firebase's free SMS quota is small; Google sign-in and test numbers cover demos. Watch usage in the pilot.
- Revocation is immediate for refresh tokens and within 15 minutes for access tokens.
