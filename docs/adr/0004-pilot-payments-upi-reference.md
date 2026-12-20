# 0004. Pilot payments by direct UPI with reference and confirmation

- Status: Accepted
- Date: 2026-12-20

## Context

Karma must only grow from real, paid work. A payment gateway with split settlements (Razorpay Route) proves payment strongly, but needs a registered business, KYC approval (days to weeks) and per-transaction fees. The pilot must start now at ₹0, and KREDIT must not hold customer money without a licence.

## Decision

For the pilot, the customer pays the worker **directly** from any UPI app (the API provides a standard `upi://pay` link), records the **12-digit UTR**, and the **worker confirms** the money arrived. Only confirmed payments earn Karma. A UTR can be used once. If the worker says it did not arrive, a dispute opens.

The `payments` table has a `method` column (`upi_direct` | `gateway`) so a gateway adapter can be added without changing the rest of the system.

## Alternatives considered

- **Razorpay Route from day one:** strongest proof, but blocked on KYC and costs fees.
- **No payment tracking:** cash jobs would make Karma meaningless.

## Consequences

- Collusion is possible (worker "confirms" a fake payment). It is limited by the anti-gaming rules: minimum value, repeat-pair cap, new-rater discount, shared device and shared UPI checks, daily cap, flags and admin freeze.
- Moving to a gateway later strengthens proof without changing the Karma engine.
