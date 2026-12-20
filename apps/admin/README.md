# KREDIT admin portal

The back office for the KREDIT team: pilot numbers, people, risk flags, disputes, support and DPDP
data requests, the team, and the audit log. It is a separate product from the user app, on its own
URL, with its own accounts. Design and security choices: [ADR 0009](../../docs/adr/0009-separate-admin-portal.md).

```mermaid
flowchart LR
    T["KREDIT team member"] --> CA["Cloudflare Access<br/>(allow-listed emails)"]
    CA --> P["Admin portal<br/>static site"]
    P -->|"email + password + 6-digit code"| API["KREDIT API /admin/v1"]
    O["Owner"] -->|"invite link, 24 h, one use"| T
```

## What each role can do

| | Owner | Ops | Support | Viewer |
|---|:-:|:-:|:-:|:-:|
| Dashboard | ✔ | ✔ | ✔ | ✔ |
| People (masked), flags, disputes, support queue | ✔ | ✔ | ✔ | |
| Reply to support requests | ✔ | ✔ | ✔ | |
| Show a full phone, email or UPI ID (logged with reason) | ✔ | ✔ | | |
| Review flags, resolve disputes, freeze Karma, suspend, make leaders | ✔ | ✔ | | |
| Resolve support requests | ✔ | ✔ | | |
| Invite people, change roles, disable members | ✔ | | | |
| Correct Karma, read the audit log | ✔ | | | |

## Run it locally

```bash
pnpm install
pnpm --filter @kredit/api dev:local   # terminal 1: API at http://localhost:3000, prints an owner invite link
pnpm --filter @kredit/admin dev       # terminal 2: portal at http://localhost:5174
```

Open the invite link from terminal 1, scan the QR code with any authenticator app, choose a
password (12+ characters), type the 6-digit code, done.

## Deploy (₹0)

See [deployment.md](../../docs/operations/deployment.md#5-admin-portal-and-first-owner): Cloudflare
Pages for hosting, Cloudflare Access in front, `VITE_API_URL` pointing at the API.

## Rules the portal follows

- No sign-up screen. Lost phone? An owner sends a new invite.
- The session lives in the browser tab only (`sessionStorage`) and ends after 8 hours.
- Personal data is masked. Every sensitive action asks for a reason, which goes to the audit log.
- The page asks search engines not to index it and sends no referrer.

## Structure

```
src/
├── App.tsx            routes and the signed-in shell
├── lib/               API client, hash router, formatting, data loading
├── components/        Layout (sidebar) and UI kit (Card, Stat, Bars, ReasonDialog…)
└── pages/             SignIn, Invite, Dashboard, Users, UserDetail, Flags, Disputes,
                       Tickets (+ TicketDetail), Team, Audit
```
