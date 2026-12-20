# Go live: what the founder does

Everything in the code is ready. This page lists only the steps that need **your accounts,
your clicks or your decisions**. All of them are free. Allow about two hours, in this order.

Keep a password manager (or a private notebook) open: three values must be saved forever.

| You will create | Cost | Why |
|---|---|---|
| Supabase project | ₹0 | The database, in Mumbai so data stays in India |
| Firebase project | ₹0 | Phone SMS codes and Google sign-in |
| Render web service | ₹0 | Runs the KREDIT server |
| Cloudflare account | ₹0 | Hosts the staff admin portal behind an extra login |
| A few GitHub settings | ₹0 | Point the website and Android app at the real server |

---

## Step 0. Choose two names (2 minutes)

- **Server name:** `kredit-api` (gives `https://kredit-api.onrender.com`). If Render says it is
  taken, pick another and use it everywhere below.
- **Admin portal name:** something hard to guess, for example `ops-kredit-7f3k`
  (gives `https://ops-kredit-7f3k.pages.dev`).

## Step 1. Database: Supabase (10 minutes)

1. Sign up at supabase.com → **New project**.
2. Region: **South Asia (Mumbai)**. Set a strong database password and save it.
3. When it is ready: **Connect** (top bar) → **Session pooler** → copy the URI. Replace
   `[YOUR-PASSWORD]` with your password. This is your **DATABASE_URL**. Keep it private.

## Step 2. Sign-in: Firebase (15 minutes)

1. Go to console.firebase.google.com → **Create a project** (Google Analytics: off).
2. **Build → Authentication → Get started.** Under **Sign-in method** enable **Phone** and
   **Google**.
3. **Authentication → Settings → Authorised domains → Add domain:** `adirajnk-tech.github.io`.
4. **Project settings (gear) → General → Your apps → Web (`</>`)**. Name it "KREDIT web" and
   register. Copy four values from the code shown: `apiKey`, `authDomain`, `projectId`, `appId`.
5. Optional, for testing without using SMS: **Authentication → Sign-in method → Phone →
   Phone numbers for testing**, add your number with a fixed code.

The free plan sends only a small number of SMS codes per day. Hosts and customers should use
**Continue with Google** so the SMS codes are kept for workers.

## Step 3. Server: Render (20 minutes)

1. Sign up at render.com with GitHub → **New → Blueprint** → choose the `kredit` repository.
2. Render asks for the values below. For the two marked **save forever**, use your password
   manager's generator to make a random value of 48 or more letters and numbers, save it there,
   then paste it.

| Name | Value |
|---|---|
| `DATABASE_URL` | From step 1 |
| `PUBLIC_BASE_URL` | `https://kredit-api.onrender.com` |
| `CORS_ORIGINS` | `https://adirajnk-tech.github.io` |
| `FIREBASE_PROJECT_ID` | `projectId` from step 2 |
| `HASH_PEPPER` | Random, 48+ characters. **Save forever. Never change it.** |
| `DATA_ENCRYPTION_KEY` | Random, 48+ characters. **Save forever. Never change it.** |
| `ADMIN_PORTAL_URL` | `https://ops-kredit-7f3k.pages.dev` (your name from step 0) |
| `ADMIN_BOOTSTRAP_EMAIL` | Your own email (only until step 6) |
| Others (`EXPO_ACCESS_TOKEN`, `SUPABASE_*`) | Leave empty for now |

3. **Apply.** When the deploy is green, open `https://kredit-api.onrender.com/health/ready`.
   It should say `ok`.
4. In the service → **Environment**, copy the value of `CRON_SECRET` for step 4.

## Step 4. Point the website and app at the server: GitHub (10 minutes)

In the repository: **Settings → Secrets and variables → Actions**.

**Variables** tab → **New repository variable**, one at a time:

| Name | Value |
|---|---|
| `KREDIT_API_URL` | `https://kredit-api.onrender.com` |
| `FIREBASE_API_KEY` | `apiKey` from step 2 |
| `FIREBASE_AUTH_DOMAIN` | `authDomain` from step 2 |
| `FIREBASE_PROJECT_ID` | `projectId` from step 2 |
| `FIREBASE_APP_ID` | `appId` from step 2 |
| `DONATION_UPI_ID` | Optional: your UPI ID for the "Support KREDIT" QR |
| `DONATION_NAME` | Optional: the name shown with the QR |

**Secrets** tab → **New repository secret**: `KREDIT_CRON_SECRET` = the value from step 3.4.

Then **Actions** → **Website** → **Run workflow**, and **Android APK** → **Run workflow**. When
both are green, the website and the APK use the real server and real sign-in, and the demo
banner is gone.

## Step 5. Staff admin portal: Cloudflare (20 minutes)

1. Sign up at cloudflare.com → **Workers & Pages → Create → Pages → Connect to Git** → the
   `kredit` repository. Project name: your admin name from step 0.
2. Build command:
   `pnpm install --frozen-lockfile --filter @kredit/admin... && pnpm --filter @kredit/admin build`
   Output directory: `apps/admin/dist`. Environment variable:
   `VITE_API_URL` = `https://kredit-api.onrender.com`. **Save and deploy.**
3. **Zero Trust → Access → Applications → Add → Self-hosted.** Domain: your `pages.dev`
   address. Policy: **Allow**, **Emails**, list the emails of your team. Now strangers cannot even
   open the portal page.

## Step 6. Become the first admin owner (5 minutes)

1. Render → your service → **Logs**. Search for `First admin owner invite` and open the `url`
   in that line on a computer.
2. Scan the QR code with an authenticator app (Google Authenticator, Microsoft Authenticator,
   Aegis or 2FAS), choose a password, and you are in.
3. Back in Render → **Environment**, delete `ADMIN_BOOTSTRAP_EMAIL` and save.
4. Invite your team from **Team** inside the portal.

## Step 7. Before inviting the public (with a lawyer)

These cannot be done in code. The briefing document for reviewers lists the questions.

- Written opinion on ride cost-sharing in Goa (Motor Vehicles Act). Until then, launch to a
  small closed group only.
- Terms of Use, Privacy Notice, Community Guidelines and Review Policy, reviewed by counsel.
- Name a grievance officer and publish an email for complaints and data requests.
- Write down who does what if there is a data breach.

## Step 8. Check it works (15 minutes)

1. Open the website on your phone → **Open the web app** → sign in with your number.
2. Install the APK from the website → **Sign in with mobile number** → the browser opens → enter
   the SMS code → you return to the app signed in.
3. Post a test job from one phone and accept it from another. Pay ₹1 by UPI and confirm it.
4. In the admin portal, check **Dashboard**, **People** and **Community**.

## Optional, later

| What | Cost | How |
|---|---|---|
| WhatsApp alerts | Paid per message by Meta | Set `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` on Render |
| Photo uploads and push notifications | Free tiers | See [configuration.md](configuration.md) |
| Play Store listing | US$25 once | Needs an app signing key and store listing |

If any step shows an error, copy the exact message and send it to the developer.
