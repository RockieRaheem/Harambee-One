# HarambeeOne Architecture

## Product boundary

HarambeeOne is led by **Bursar Operations**. It covers the minimum learner identity and placement data needed for finance, fee setup, learner ledgers, collections, receipts, arrears, statement reconciliation, finance reports and audit evidence. **Harambee Support** is an implemented, consent-controlled companion workflow for verified learner obligations, published campaigns, and test-only Stellar donations. See the [current project guide](PROJECT_GUIDE.md) for the complete reviewer and developer journey.

Production sponsor administration and programmable or real-money settlement are deferred product areas. General school administration and academics remain outside the product.

## Delivery gate

Backend and build verification do not by themselves clear deployment, isolated signed-in browser, recovery, privacy, security, or regulated-payment gates. [Production readiness](PRODUCTION_READINESS.md) and the [roadmap](MVP_ROADMAP.md) record the remaining evidence.

## Core rule

The operational PostgreSQL ledger is authoritative for school finance. Personally identifiable learner information remains in the protected operational database.

## Financial truth

- Provider transaction = immutable source event.
- Payment allocation = how a source event is applied to a learner.
- Ledger entries = authoritative explanation of the learner balance.
- Reconciliation = evidence that a provider transaction was matched to the correct learner account.

## Production topology

```text
Next.js browser interface
  -> same-origin Next.js API gateway
  -> FastAPI workflow and authorization service
  -> Supabase PostgreSQL ledger, tenant controls, and audit evidence
```

Supabase Auth provides the session identity, but operational authorization is derived by FastAPI from school membership and resource ownership. SchoolPay, bank and Mobile Money channels can be recorded and reconciled against evidence; automated provider collection and messaging are not claimed as live integrations. Neither a provider nor a wallet becomes the school financial system of record.

The optional Stellar Testnet path sends native test XLM directly from a donor wallet to a school-owned wallet; FastAPI verifies the Testnet proof before posting local school credit. It is not a smart contract, production payment rail, or on-chain mirror of the school audit register.

## Period close boundary

Closing a period is a database transaction, not a visual status change. The service locks the period, re-runs the financial controls, freezes learner and school totals, records the authenticated actor and audit event, and assigns a deterministic evidence hash before committing the closed status. Snapshot-backed periods remain immutable; balance carry-forward and controlled reopening use later compensating workflows rather than rewriting the close.

## Repository boundaries

The active runtime is the Next.js web app and FastAPI backend. Supabase PostgreSQL remains the private financial authority, including contribution settlement and immutable audit evidence. See the [project guide](PROJECT_GUIDE.md) for detailed ownership.

## Automation boundary

Automation can read authorised finance data, explain, recommend and flag. It cannot bypass business rules, approve financial changes or merge uncertain learner identities.
