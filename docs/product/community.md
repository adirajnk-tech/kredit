# Community features: rides, skills, places, progress, voice

These features turn KREDIT from a job app into a Goa-wide trust network. They all follow three rules:

1. **Karma stays earned.** Community Karma is small, capped per 30 days, blocked between accounts on the same phone, and can never be bought, sold or transferred.
2. **Numbers are private until both people agree.** Phone numbers appear only after a driver accepts a seat or a helper accepts a skill request.
3. **User pages show guidance, not formulas.** The app and website say "be on time" and "very close to you". Weights, caps and scores live in this folder and in the admin portal only.

## Shared rides (fuel cost-share only)

| Rule | Value | Why |
|---|---|---|
| Who can offer | Adults with at least one verification badge (a selfie is enough) | Drivers carry strangers |
| Trips per driver per day (IST) | 4 | Keeps it a shared commute, not a taxi business |
| Seats | car 1–4, bike or scooter 1 | Legal seating |
| Distance | 1–150 km | Goa-sized trips |
| How far ahead | up to 7 days | |
| Match radius | pickup and drop each within 2.5 km | Same-route matching |
| Road distance | straight line × 1.3 | No paid maps API needed |
| Fuel cost | distance ÷ mileage × petrol price | Mileage clamped (car 8–30, two-wheeler 25–90 km/l), price clamped ₹80–120/l so nobody inflates it |
| Share | total ÷ (riders + driver), rounded **up** to the next rupee | The driver pays a share too, so there is no profit |
| Settle | per rider: **UPI share** (paid to the driver's UPI after arriving) or **Karma ride** (free) | Person's choice |
| Karma ride | driver gets 3 Karma per rider, max 30 ride Karma per 30 days, none if the two accounts share a phone | |
| Booking closes | 15 minutes after departure | |
| Driver promise | `costShareOnly: true` is required by the API; the app shows the promise as a tick box | Legal record |

**Legal position.** The Motor Vehicles Act, 1988 treats carrying passengers for "hire or reward" in a private vehicle as a transport service that needs a permit. KREDIT rides are designed as cost-sharing of a trip the driver is making anyway: no fare is set by the driver, the share is computed by the app from fuel cost only, the driver pays an equal share, and trips are capped. This mirrors how carpool apps operate in India, but it is **not legal advice**: get a short opinion from a Goa lawyer before a public launch (see [launch readiness](../launch-readiness.md)). Goa's taxi unions are sensitive to app-based rides, so the marketing never says "taxi" or "cab".

Flow: driver offers → riders search by route → rider picks UPI share or Karma ride and asks for a seat → driver accepts (numbers are now shared both ways) → after departure the rider taps **I arrived safely**, which fixes the share → UPI link opens with the exact amount. SOS is available to the driver and confirmed riders during an open ride.

API: `POST/GET /v1/rides`, `GET /v1/rides/mine`, `GET /v1/rides/:id`, `POST /v1/rides/:id/book`, `POST /v1/rides/:id/bookings/:bookingId/accept|decline|cancel`, `POST /v1/rides/:id/cancel`, `POST /v1/rides/:id/arrived`.

## Skill exchange

| Rule | Value |
|---|---|
| Listings per person | 5 active |
| Exchange | money, Karma or either; money is paid directly, KREDIT never holds it |
| Search radius | 15 km (online listings everywhere) |
| Open requests per learner | 5 |
| Karma for teaching | 5 per session the learner confirms with 3+ stars, max 40 skill Karma per 30 days |
| Same pair | Karma at most once per 7 days; none if the accounts share a phone |
| Scam guard | listings that mention fees, deposits or advance payments are refused |

Flow: helper lists a skill → learner sends a request with a message → helper accepts (numbers shared) → they meet → learner confirms and rates.

API: `POST /v1/skills`, `PATCH /v1/skills/:id`, `GET /v1/skills`, `GET /v1/skills/mine`, `POST /v1/skills/:id/request`, `POST /v1/skill-sessions/:id/accept|decline|cancel|complete`. Staff can hide a listing: `POST /admin/v1/skills/:id/hide`.

## Place ratings (hotels, homestays, villas, restaurants, shops)

Two separate scores per place: **guests** and **workers** ("pays on time", "safe for women", "late payment"). Only accounts with the worker role can rate as a worker.

| Rule | Value |
|---|---|
| Score | Bayesian average with a prior of 3.5 stars weighted as 3 reviews |
| Verified visit | review written within 300 m of the place counts fully; others count half |
| Duplicates | adding a place with the same name within 150 m returns the existing one |
| Reviews per person | one per place per perspective (rewriting replaces it), at most 10 a day |
| Privacy | reviews show the first name only; comments with phone numbers are refused |

API: `GET/POST /v1/places`, `GET /v1/places/:id`, `POST /v1/places/:id/reviews`. Staff: `POST /admin/v1/places/:id/hide`.

## Levels, badges, streaks and quests

`GET /v1/me/progress` returns the level name, progress to the next level (0–1), weekly streak, badges and this week's quests. It never returns XP or point values.

| Activity | XP |
|---|---|
| Paid job | 10 |
| On time | 2 |
| Community event | 8 |
| Shared ride (driver) | 4 |
| Taught a skill | 6 |

Levels: Naya 0 · Sahayak 50 · Kushal 150 · Vishwasu 400 · Ustad 900 · Goa Star 2,000.
Streak: consecutive IST weeks (Monday start) with real activity; this week or last week keeps it alive.
Weekly quests: 2 paid jobs, a 5-star rating, a community event, a shared ride or taught skill.
Badges: first job, 10 and 50 jobs, five 5-star ratings, always on time, community hero, road buddy, mentor, verified, on fire (4-week streak), local hirer.

## Voice assistant

The app's **🎙️ Ask** button (Home) opens a voice screen. It understands short requests in English, Hindi and Hinglish with on-phone keyword rules (`apps/mobile/src/domain/voice.ts`, tested): SOS first, then Karma, offers, rides, skills, places, events, verification, hiring ("plumber chahiye") and help. Answers are spoken with the phone's own text-to-speech (`expo-speech`). Listening uses the browser's speech recognition on the web; on Android people tap the microphone on their keyboard. Offer cards have a 🔊 button that reads the offer aloud. No audio is recorded or sent to KREDIT. Cost: ₹0.

## WhatsApp

- **Free, always on:** "Share on WhatsApp" for rides, and "WhatsApp" buttons once a number is shared, use `wa.me` links. KREDIT sends nothing itself.
- **Optional alerts:** the server can send a template message through the WhatsApp Cloud API to people who gave the `whatsapp` consent. Meta charges per template message in India outside the 24-hour customer service window ([pricing](https://developers.facebook.com/docs/whatsapp/pricing)), so it is **off by default** to keep the pilot at ₹0. Turn it on with `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` ([configuration](../operations/configuration.md)).

## Reports and moderation

Every ride, skill listing, place and place review in the app has a small **🚩 Report** link. A
report has a reason (unsafe, scam or money request, fake, rude or offensive, wrong information,
other) and optional details.

| Rule | Value | Why |
|---|---|---|
| Automatic hiding | none | One angry person must not be able to take down someone's post |
| Reports per person per thing | 1 | Repeats return `duplicate: true` and change nothing |
| Reports per person per day | 10 | Reporting cannot be used to harass |
| Own posts | cannot be reported | Avoids noise (adding a place is not "owning" it, so places can be) |
| Who is told | nobody | The poster never learns who reported them |

Staff see the queue on **Admin portal > Community**, grouped by target with the most-reported
first. One decision closes every report about that target:

- **Take down**: rides are cancelled with their seats, listings and places hidden, reviews deleted.
- **Dismiss**: the reports were wrong; nothing changes.
- **Mark handled**: you acted another way (for a person, suspend them from their page first).

The same page shows the week's numbers and the newest rides, skills and places, with **Hide** for
listings and places. Code: `apps/api/src/modules/reports`. Runbook:
[operations/runbook.md](../operations/runbook.md#community-reports).

## Website contribution QR

The landing page has a "Support KREDIT" section. When the repository variable `DONATION_UPI_ID` is set, the site build writes a UPI QR (`scripts/donation-qr.mjs`) and shows ₹51/₹101/₹251 buttons; otherwise it says "opening soon". It is worded as a voluntary contribution, not a charity donation (no 80G tax benefit), and it never appears inside the worker app.
