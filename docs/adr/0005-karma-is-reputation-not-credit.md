# 0005. Karma is a reputation score, not a credit score

- Status: Accepted
- Date: 2026-12-20

## Context

The pitch describes Karma as alternative credit data for banks. Under the Credit Information Companies (Regulation) Act, 2005, carrying on the business of credit information needs a certificate of registration from the RBI. Lending features also bring RBI digital lending rules.

## Decision

- Karma is described everywhere as a **reputation score** about work quality and reliability.
- Release 0.1 shares nothing with lenders. The only external view is the worker's own public card, which the worker chooses to share.
- Future credit use will go through a licensed credit bureau or regulated lender, with explicit per-partner consent recorded in the consent ledger.

## Consequences

- Product copy, API field names and docs avoid "credit score" and "collateral".
- The consent ledger and audit trail are designed so partner sharing can be added with proper consent later.
