# HarambeeOne: product and technical guide

**Reviewed against the repository on 1 January 2027.** This is the entry point for a school reviewer, donor, developer, or auditor. It describes the checked-in application, not an assertion that the public deployment is on the same revision. The [roadmap](MVP_ROADMAP.md) is the authority for delivery status and verification evidence.

## In one minute

HarambeeOne is a bursar-first school-finance application for Uganda. A school records learners, terms, class fees and requirements; issues traceable receipts; follows up unpaid balances; reconciles collections; and closes a term without rewriting its history. Harambee Support adds a consent-controlled way to raise money against a real, school-verified learner obligation.

The school database, **not a wallet or an AI model**, is the financial system of record. A Stellar Testnet donation is a demonstration payment: the donor sends test XLM directly to a school-controlled Testnet account, and the server verifies the transaction before issuing a school receipt, crediting the learner account, and increasing campaign progress. Test XLM has no cash value. There is **no deployed Stellar smart contract** in this donation path.

This is an actively developed MVP, **not approved for real learner data or real-money donations**. Read [Production readiness](PRODUCTION_READINESS.md) before any pilot or release.

## Who uses it

| Person | Main work | Boundary |
| --- | --- | --- |
| School owner | School setup, staff access, payment destinations, safeguarding approval, high-impact decisions | Privileged actions can require recent MFA; approval is not delegated to AI. |
| Bursar | Fees, requirements, learner accounts, arrears, reports, and period work | Posted history is corrected with new evidence, not edited in place. |
| Cashier | Receive and allocate payments, work with receipts, and settle permitted support contributions | Cannot take owner-only approval or broad administrative actions. |
| Auditor | Read authorized finance, reports, reconciliation, and audit evidence | Read-only role; access remains school-scoped. |
| Guardian | See only school-linked learner accounts; consent to, prepare, and follow a private support request | Public name and photo need separate consent and school review. |
| Donor | Discover published campaigns, make a permitted test donation, track verification and receipt | Never receives private learner-ledger access or signs with a key held by HarambeeOne. |

The exact permission matrix is enforced by [`auth.py`](../apps/backend/src/harambeeone_api/auth.py), not by hiding controls in the interface. One person may have different membership roles in different school sections.

## A bursar's day: the operating journey

1. **Set up the school and period.** An owner configures the school section, academic year, term, relevant classes and optional streams. Staff work inside a selected school and operational period.
2. **Register or place learners.** Record the minimum identity, guardian links and class placement needed for finance. A published whole-class fee and applicable published requirements can attach to a new placement. Drafts do not become learner debt.
3. **Prepare charges.** Define class/stream/residence or learner-specific fee plans, installment schedules, and monetary or physical requirements. Review the billing preview; publish only after resolving conflicts. Published charges become traceable account entries.
4. **Collect and allocate.** Search the learner, inspect live obligations and older carried balances, receive via an active school channel, allocate to the right obligation, and issue an official receipt. A receipt must not silently overpay an obligation.
5. **Reconcile and follow up.** Match bank/provider statements, review unidentified items and cashier batches, then work arrears with internal contact history. Reports show collections and corrections within the chosen school, period, dates and filters.
6. **Close and advance the term.** The server checks unresolved controls before closing. The close preserves a snapshot. Balance carry-forward and each learner's continuation, repetition, promotion, hold, completion or departure are reviewed; the new period has its **own** fee and requirement rules. Moving a learner does not erase the old term's charges, payments or placement history.

Useful screens include the school dashboard, Classes, Learners, Fees, Requirements, Payments, Reconciliation, Arrears, Reports, Academic periods, and Audit. The learner statement is the place to explain an individual balance; a receipt is proof of a recorded school transaction, not proof that a bank or blockchain transfer settled unless its external evidence was separately verified.

### What a balance means

The learner account is calculated from dated ledger entries: opening or carried balance plus charges and requirements, minus allocated payments and credits, with later corrections recorded as additional entries. A refund or reversal **increases** the learner's amount due when it removes a previously credited payment. Published history, close snapshots and audit events are retained as evidence. School totals must be read from the same period and scope as the learner statement; a donor's pending pledge is not a posted payment.

## A support campaign: consent to verified progress

1. School staff identify an actual unpaid obligation and make a private referral.
2. The linked guardian reviews the notice and records scoped consent; a capable learner's view is handled separately. The guardian can prepare a private case, reason for help, requested amount and an optional learner photo for school review.
3. The school checks the live obligation, public wording and safeguarding evidence. An owner makes the human publication decision. Gemma review is optional and cannot publish, approve, or change the ledger.
4. A public campaign shows only approved details. Depending on explicit consent, that can mean an anonymous story or an approved name and photo. Private guardian context, admission numbers, contacts and detailed ledger data stay private.
5. A donor pays **to a verified school destination**, never to a guardian or learner account. An unverified pledge remains pending. After independent settlement verification, the receipt, learner credit and campaign progress are posted together.
6. Withdrawal stops new fundraising while preserving legally necessary financial and audit evidence. A reduced live obligation can reduce the campaign target; the public bar must represent **verified**, not promised, support.

### Stellar Testnet donation path

The owner registers a school-controlled, active Stellar Testnet G-address. The donor chooses an amount, then either signs in the supported browser wallet or uses another wallet that can send native XLM on **Testnet** with a text memo. The server creates an expiring checkout containing the exact sender, school destination, XLM amount and anonymous memo. After payment, the server checks the Testnet network and successful transaction, exact sender/destination/amount/memo and checkout window. Repeated confirmation of the same payment must not create another school credit. The [demo checklist](STELLAR_DEMO.md) gives the wallet steps and safe recovery route when verification is delayed.

**What is public on-chain:** a Testnet payment, its accounts, amount, memo and transaction hash. **What is not on-chain:** the learner's identity, fee statement, consent evidence, school receipt and full school audit register. The Audit screen can link a related confirmed donation to a Testnet explorer; its database audit fingerprint is **not** an on-chain anchor. Do not describe the whole ledger as immutable *on Stellar*.

## Other system boundaries

- **Multiple school sections and exchange:** staff access is section-scoped; a reviewed learner transfer creates a new placement while the originating section retains its own financial history. Owner-managed service credentials and signed webhooks support limited, versioned exchange with other systems, but are not a general data-export permission.
- **Data governance:** owners can configure a versioned retention-review policy and place legal holds. Eligibility is decision support; it does not automatically erase a learner or financial record. Sensitive-profile access is separately evidenced without copying the disclosed values into the access log.
- **Notifications:** guardian, donor and school updates live in role-scoped activity views. In-app notices are distinct from external message delivery, which depends on configured providers and policy.
- **AI assistance:** Gemma can help explain or flag a case only within its consent and role scope. Its output is not financial evidence and never substitutes for a guardian's consent, school review, or an owner decision.
- **Outside this product:** grading, teaching, attendance, payroll, procurement, production escrow, and automated real-money payout are not delivered by these workflows.

### Important refund limitation — deferred

The current payment-correction and Support reversal workflows create compensating **database/learner-ledger** entries. They do **not** initiate or prove an outbound Stellar transfer to the donor. A negative UGX report row or a status labeled “refund” therefore means an **accounting correction only**, not that the donor received test XLM or real money back. Do not present or issue it as a completed payout. Until a separate, approved payout-and-reconciliation workflow exists, investigate any return of funds with school treasury outside this application and retain independent evidence. No refund behavior is being changed as part of this documentation work.

## Technical architecture

```text
Browser: Next.js staff, guardian and donor interfaces
  -> same-origin Next.js API routes and session gateway
  -> FastAPI authorization, validation and business workflows
  -> Supabase PostgreSQL: school data, financial ledger, RLS and audit

Supabase Auth -> session identity; school membership -> operational authority
Stellar Testnet Horizon -> independent donation proof verification
Gemini/Gemma -> optional, consented, read-only assistance
```

The web app does not write school finance directly. FastAPI derives school membership and role from the authenticated identity, checks resource ownership, and runs financial writes in database transactions. Migrations in [`apps/backend/migrations/versions`](../apps/backend/migrations/versions) define schema, constraints, indexes, tenant policies and ledger controls. Browser and API layers must not treat a caller-supplied `school_id` as authorization.

| Concern | Primary code |
| --- | --- |
| Web routes, portals and same-origin gateway | [`apps/web`](../apps/web) |
| API registration and health | [`main.py`](../apps/backend/src/harambeeone_api/main.py) |
| Identity, roles and school scoping | [`auth.py`](../apps/backend/src/harambeeone_api/auth.py), [`onboarding.py`](../apps/backend/src/harambeeone_api/onboarding.py) |
| Learners, placement and transfer | [`students.py`](../apps/backend/src/harambeeone_api/students.py), [`learner_transfers.py`](../apps/backend/src/harambeeone_api/learner_transfers.py) |
| Periods, close, carry and rollover | [`periods.py`](../apps/backend/src/harambeeone_api/periods.py), [`rollover.py`](../apps/backend/src/harambeeone_api/rollover.py), [`reopening.py`](../apps/backend/src/harambeeone_api/reopening.py) |
| Charges, collections and learner statements | [`billing.py`](../apps/backend/src/harambeeone_api/billing.py), [`finance.py`](../apps/backend/src/harambeeone_api/finance.py), [`accounts.py`](../apps/backend/src/harambeeone_api/accounts.py) |
| Reconciliation, reports and audit | [`reconciliation.py`](../apps/backend/src/harambeeone_api/reconciliation.py), [`reports.py`](../apps/backend/src/harambeeone_api/reports.py), [`audit.py`](../apps/backend/src/harambeeone_api/audit.py) |
| Guardian cases, campaigns and donation verification | [`support.py`](../apps/backend/src/harambeeone_api/support.py), [`stellar_payments.py`](../apps/backend/src/harambeeone_api/stellar_payments.py) |
| Data models and migrations | [`models.py`](../apps/backend/src/harambeeone_api/models.py), [`migrations/versions`](../apps/backend/migrations/versions) |

The generated FastAPI OpenAPI page at `http://localhost:4101/docs` is the current endpoint-level contract. [API overview](API_OVERVIEW.md) is a navigation aid, not a substitute for the running schema or route tests.

## Developer quickstart

Use synthetic data and a non-production Supabase project. The [README](../README.md#local-setup) and [`.env.example`](../.env.example) contain the full prerequisites and variable names; never commit `.env` or paste secrets into tickets.

```powershell
Copy-Item .env.example .env
pnpm.cmd install
uv sync --directory apps/backend
pnpm.cmd db:migrate
pnpm.cmd dev
```

Open `http://localhost:3000` for the web app, `http://localhost:4101/docs` for the API, and `http://localhost:4101/health/readiness` for database readiness. Apply migrations only after checking the database target and existing revision; do not run mutation tests against a shared or real-data school. For the optional donation demo, follow [Stellar demo](STELLAR_DEMO.md) and enable the Testnet flag only in the intended environment.

### Verification, not just compilation

```powershell
pnpm.cmd --filter @harambeeone/backend test
pnpm.cmd --filter @harambeeone/backend lint
pnpm.cmd --filter @harambeeone/web lint
pnpm.cmd --filter @harambeeone/web build
pnpm.cmd test:e2e
```

The first four commands exercise unit/integration checks, linting and a production web build. The default Playwright command covers signed-out security checks; **authenticated and mutating browser journeys require dedicated isolated E2E accounts and the safety gates** in [Production readiness](PRODUCTION_READINESS.md). Database-specific verification scripts are listed in the [README](../README.md#database-verification). A passing suite is evidence for its tested scope, not proof of every browser, provider, network, legal or operational condition.

### When something fails

- **503 / “finance database temporarily unavailable”:** check API readiness and the API logs, then verify database reachability, credentials, TLS and Alembic revision. Do not retry a financial mutation blindly; check whether a receipt or contribution was already recorded.
- **Donation sent, verification pending:** inspect the same Testnet transaction and retry verification of the **same** checkout/hash. Do not create a second payment solely because the UI timed out.
- **Unexpected balance:** compare the learner statement, allocations, period carry-forward and correction entries. Never repair a posted balance by editing the total in SQL.
- **Hosted UI differs from source:** confirm both the web and API deployment revisions and their server-only environment settings. A healthy landing page is not proof that the finance or wallet journey works.

## What is ready, and what is not

The repository contains implemented school-finance, consent, campaign and Testnet-verification workflows, with automated tests and historical migration evidence. It does **not** establish current production approval. The latest roadmap still calls for isolated signed-in end-to-end journeys, controlled database/recovery evidence, and further privacy, upload, monitoring, capacity, security, payments and legal gates. The live Vercel version may lag this source. Use synthetic learner data and Testnet funds until the [release gates](PRODUCTION_READINESS.md) have named owners and current evidence.

Do not infer a production payment rail from “verified donation”: the Stellar route is Testnet-only, manual payment channels depend on independent school reconciliation, and no app-held secret key or escrow contract manages donor money.

## Further reading

- [README](../README.md): scope, setup and current verification history.
- [MVP roadmap](MVP_ROADMAP.md): authoritative implementation and gate status.
- [Security and privacy](SECURITY.md): access, consent and deployment controls.
- [Stellar demo](STELLAR_DEMO.md): safe Testnet setup and donor walkthrough.
- [Production readiness](PRODUCTION_READINESS.md) and [database production gate](DATABASE_PRODUCTION_GATE.md): remaining release evidence.
- [Architecture](ARCHITECTURE.md) and [API overview](API_OVERVIEW.md): concise technical maps.
