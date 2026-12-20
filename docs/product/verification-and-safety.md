# Verification and safety

How KREDIT keeps people safe without storing ID numbers. This is the reference for the rules in
`apps/api/src/modules/verification`, `trust-safety/application/safety.ts` and
`trust-safety/domain/scam-detector.ts`.

## Verification levels

| Level | How | Valid for | Who checks |
|---|---|---|---|
| 0 | Phone number (OTP at sign-in) | always | automatic |
| 1 | Live selfie from the front camera (no gallery) | 1 year | staff, in the admin portal |
| 2 | A government ID **seen in person** at a camp or by a volunteer | 2 years | staff record "seen", never the number |
| 3 | Police verification certificate (Goa Police citizen portal or station) | 1 year | staff |
| badge | 3 vouches from experienced workers | while vouches stand | automatic |
| badge | Host property visited | 1 year | staff |

```mermaid
flowchart LR
  A[New worker] -->|jobs 1-3| B{4th job?}
  B -- verified or 3 vouches --> C[Keep working]
  B -- not yet --> D[Asked for one check]
  D -->|selfie| E[Admin review queue]
  E -->|approve| C
  E -->|send back with note| D
```

Rules (from `VERIFICATION_POLICY`):

- A new worker can take **3 jobs** before one check is needed, so nobody waits to start earning.
- **No ID numbers anywhere.** The API refuses Aadhaar (12 digits), PAN and voter-ID patterns in
  certificate references and staff notes. Under the Aadhaar Act only authorised entities may
  collect Aadhaar numbers, and KREDIT is not one.
- Rejections must carry a short reason, which the worker sees.

### Vouching

A worker with at least 100 Karma (30 days) and 3 paid jobs can vouch for up to 5 people they know.
Not for themselves and not for an account used on their own phone. Three vouches count as a
verification. If a vouched worker is suspended, each voucher loses 15 Karma and the vouch ends,
so people only vouch for those they really trust.

## SOS

- Shown on every active job (assigned or in progress) and on the Me tab. One tap asks to confirm,
  a second sends it, so a pocket press does nothing.
- The app gets **112** (police, fire, ambulance), **108** (ambulance) and **1091** (women helpline)
  as call buttons, plus a ready WhatsApp or SMS message with a map link for the person's
  emergency contact. None of this waits for KREDIT staff.
- The server records the location (source `sos`) and opens a `safety` request due in
  **15 minutes**. Presses within 30 minutes add to the same request.
- Runbook: [operations/runbook.md](../operations/runbook.md#sos-alert).

## Scam warnings in chat

The common job scams in India ask for a "registration fee", a deposit, or an OTP. Every chat
message is checked (English plus Hinglish, Konkani and Marathi in Latin letters):

| Signal | Example | What happens |
|---|---|---|
| Payment request | "send 500 advance first", "joining fee" | Reader sees a warning; sender gets a medium `scam_language` flag |
| OTP or PIN request | "OTP batao", "share the code" | Same. KREDIT start and finish codes inside a running job are allowed |
| Link, UPI ID, phone number | `bit.ly/...` | Reader sees a softer tip; no flag |

Messages are always delivered, so a false alarm costs nothing.

## Emergency contact

One name and number, stored encrypted with `DATA_ENCRYPTION_KEY` (AES-256-GCM). Only the owner
ever sees it, and only to alert that person after SOS.
