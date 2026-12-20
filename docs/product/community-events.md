# Community events

Leaders (society secretaries, NGO volunteers) run events such as beach clean-ups. Attendance earns a small, capped amount of Karma, kept separate in the ledger (`source = event`). Code: [`modules/events`](../../apps/api/src/modules/events/).

```mermaid
sequenceDiagram
    actor L as Leader
    participant K as KREDIT
    actor V as Volunteer
    L->>K: Create event (place, time, capacity, Karma 1 to 20)
    V->>K: Join (until full)
    Note over L,V: On the day
    L->>K: Show rotating QR (changes every 60 s)
    V->>K: Scan QR + GPS within 200 m = check in
    V->>K: Scan check-out QR + GPS = check out
    L->>K: Complete event (mark absentees)
    K-->>V: Event Karma (capped at 50 per 30 days)
```

| Rule | Value | Why |
|---|---|---|
| Who can create | `leader` or `admin` role (granted by an admin) | Accountability |
| Karma per person | 1 to 20, set by the leader | Small next to paid work |
| Cap | 50 event Karma per person per 30 days | Events cannot outweigh paid jobs |
| Check-in window | 30 minutes before start until 1 hour after end | Real attendance only |
| Distance | Within 200 m of the event pin | Presence proof |
| Code | HMAC of event and 60-second window; current or previous window accepted | Screenshots shared on WhatsApp expire within 2 minutes |
| Earns Karma | Checked in **and** out, not marked absent | Stops drive-by check-ins |
| Leader | Cannot join their own event | No self-reward |
