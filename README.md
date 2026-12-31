# HarambeeOne

<p align="center">
  <img src="apps/web/public/harambeeone-logo.png" alt="HarambeeOne logo" width="112" />
</p>

<p align="center">
  <strong>Verified school-fee funding, from contribution to learner ledger.</strong><br />
  A bursar-first platform for Uganda with consent-controlled school-fee support.
</p>

HarambeeOne brings learner billing, payments, requirements, receipts, reconciliation, arrears, and financial reporting into one accountable workspace. Its core is an immutable learner ledger: balances are calculated from traceable financial entries instead of being stored as unexplained totals.

The project also includes **Harambee Support**, an isolated workflow that lets a school turn a verified learner obligation into a consent-controlled support campaign. Contributions are never treated as received until settlement is independently verified by the school and the learner ledger is updated atomically.

## Live demo

- **Application:** [harambeeone-somafund.vercel.app](https://harambeeone-somafund.vercel.app)
- **Public campaigns:** [harambeeone-somafund.vercel.app/support](https://harambeeone-somafund.vercel.app/support)
- **API health:** [harambeeone-api.vercel.app/health](https://harambeeone-api.vercel.app/health)

The Vercel deployment uses separate Next.js and FastAPI projects. Browser requests pass through the Next.js API gateway to the FastAPI service; learner finance remains in Supabase PostgreSQL.

The checked-in application has retired its former Solana checkout. These live
URLs may still serve an earlier release until both Vercel projects are
redeployed; verify the deployed build separately before demonstrating it.

> [!IMPORTANT]
> HarambeeOne is an actively developed MVP, not a production payment processor. Real-money use still requires licensed payment-provider integrations, operational controls, backups, security review, and Ugandan privacy and legal review.

### Verification history

- On 2026-12-31, daily, weekly, and monthly collection rows now open the
  same paginated, authorized transaction dialog. Weekly/monthly details
  respect the report's selected Uganda-local date range, even when only part
  of the week or month is included, and show each receipt's date and time.
  The full backend suite (194 passed, one skipped), Ruff, web lint,
  TypeScript, and the production build passed locally. Signed-in browser
  acceptance and deployment remain outstanding.
- On 2026-12-31, dated reports now open newest first and collections can be
  grouped by Uganda day, week, or month. The report centre offers class,
  stream, channel, date, row-amount, and sort controls; its CSV uses the same
  filtered rows, while summary cards retain their full selected scope.
  The payment register also gained date, amount, and sort filters without
  changing term-wide summary totals. The backend suite (194 passed, one
  opt-in skip), Ruff, web lint, TypeScript, and the production build passed
  locally. Signed-in visual acceptance and deployment remain outstanding.
- On 2026-12-30, selecting a Daily collections row opens a dedicated,
  keyboard-accessible dialog instead of inserting details beneath the report.
  Each day shows its transactions in server-paginated pages of 25, with
  in-dialog loading, retry, and mobile layouts. Web lint, TypeScript and the
  55-route production build pass locally; signed-in browser acceptance and
  deployment remain outstanding.
- On 2026-12-30, Daily collections gained a selectable Uganda-business-day
  drill-down showing receipt time, payer, learner, channel, reference and
  correction type. Its details use the same allocations and filters as the
  aggregate, including negative refunds/reversals, and are restricted to
  authorized report readers. The full backend suite (191 passed, one skipped),
  Ruff, web lint, TypeScript and the 55-route production build pass locally.
  A signed-in visual check and deployment are still outstanding.
- On 2026-12-29, daily bursar navigation was simplified across the sidebar,
  overview, learner registry, class billing, and overdue worklist. Secondary
  setup and control routes remain available in expandable groups; the arrears
  CSV is unavailable when on-screen-only filters would make it misleading.
  Web lint, TypeScript validation, and the 55-route production build pass
  locally. Signed-in desktop/mobile acceptance is still needed.
- On 2026-12-29, the learner account gained date, category and text filters,
  clearer full-period totals/export labeling, wrap-safe responsive activity
  rows, and a simpler guardian-first layout with secondary safeguards grouped
  separately. Web lint, TypeScript and the 55-route production build pass locally. A
  signed-in visual check on desktop and mobile is still needed.
- On 2026-12-29, a learner-account load failure was traced to the configured
  database lagging behind the application's migrations. The two additive
  migrations were applied through `a6f2e9c41d83`; the runtime placement
  table and receipt index now exist, a read-only placement query succeeds,
  and 19 focused learner/billing tests pass. No learner balances or receipts
  were rewritten. A signed-in browser retry is still required.
- On 2026-12-29, the payment desk gained edit and deactivate/reactivate controls
  for school payment channels. Historical receipts remain searchable under
  inactive channels, while new payments reject them. Channel changes require
  supervisor permission and recent privileged authentication, and are audited.
  Focused tests and the full 189-test backend suite (one opt-in skip), Ruff,
  web lint, TypeScript validation, and the production web build passed locally.
  Isolated signed-in browser acceptance remains outstanding.
- On 2026-12-29, bursar dashboard totals and the receipt register were aligned
  with the school ledger: learner credits no longer hide other learners' debt,
  posted activity is not mislabeled as reconciled, and receipt search,
  pagination, and summary totals cover the full selected term. Ruff, 181
  backend tests (one opt-in skip), web lint and build, and browser-test discovery
  passed locally. The new receipt lookup index and prior movement migration
  still require controlled application to the hosted database; authenticated
  isolated browser acceptance has not yet been run.
- On 2026-12-20, Stellar testnet checkout and independent payment-proof checks
  passed 163 backend tests, including negative proof cases; Ruff, web ESLint,
  TypeScript validation, and the optimized web build passed locally. A
  separate opt-in isolated API test sent real test XLM and verified the
  receipt, learner-ledger credit, and campaign progress. The demo-only hosted
  migration was subsequently verified; the interactive browser-wallet journey
  remains unverified.
- On 2026-12-23, the other-wallet checkout gained testnet transaction lookup
  by exact sender and memo, with manual hash entry retained as a fallback.
  Web lint, TypeScript validation, and the optimized 55-route build passed;
  this does not replace an interactive donor-wallet acceptance test.
- The donor checkout now keeps amount, payment, automatic verification, and
  receipt in one step-by-step panel. Manual hash entry and older-reference
  tracking remain optional recovery paths, not required donation steps.
- Browser signing now uses the Varial SDK. Donors explicitly connect the
  extension, see their public Testnet address, and approve the payment there;
  the extension popup and ledger result still require an interactive test.
- On 2026-12-27, checkout was hardened to refuse an inactive school Testnet
  account before signing and to report failed on-chain transactions without
  posting school credit. All 167 backend tests, Ruff, web ESLint, and the
  optimized 55-route build pass locally; a
  successful browser-wallet payment remains to be demonstrated.
- On 2026-12-28, former learner accounts with outstanding balances became
  discoverable in the bursar register, payment desk, and collections worklist.
  A three-term ledger regression prevents carried balances from being counted
  twice. All 179 backend tests passed (one opt-in skip), along with Ruff,
  web ESLint, the optimized 55-route build, and browser-test discovery.
  Signed-in browser acceptance and hosted deployment were not performed.
- On 2026-12-20, the retired checkout was removed from active API, web,
  configuration, and dependencies. All 150 backend tests, Ruff, web ESLint,
  TypeScript validation, and the optimized web build passed locally.
- Historical donation evidence and migrations remain intact. New pledges and
  school verification through retired payment methods are rejected.
- The approved demo-only hosted schema reached Alembic revision
  `a0c4e8f9d217` on 2026-12-20.
- All 161 backend tests, Ruff, web ESLint, TypeScript validation, and the optimized 55-route production build pass.
- Restricted-pilot controls, recent MFA for privileged actions, controlled learner-data lifecycle workflows, and role-minimized learner profiles are implemented.
- Sensitive learner-profile disclosures create immutable, tenant-private, value-free access evidence; actual learner and guardian values are not copied into that evidence.
- The public Vercel deployment, API health, database readiness, public campaign list, and published campaign detail journey return successful production responses.
- Production approval remains blocked on the incomplete R5-R8 privacy, upload, observability, and capacity gates; isolated authenticated E2E journeys and provider-side backup/recovery evidence also remain outstanding.

## Product scope

The active product serves the school bursar and the minimum learner, guardian, and school structure needed for finance.

### Implemented

- Supabase email/password and Google authentication.
- Tenant-scoped owner, bursar, cashier, and auditor permissions.
- Institution onboarding, Ugandan school structures, classes, and optional streams.
- Academic years and terms with draft, open, closing, closed, and controlled-reopen states.
- Learner registration, guardian records, import, placement, status changes, and transfers. Same-term class and stream moves require an impact review and reason, preserve posted charges, and retain movement history.
- Flexible fee plans by class, stream, boarding status, or selected learners. Draft plans can be edited or removed before posting; published charges remain immutable and are corrected through audited learner adjustments.
- Fixed-amount and percentage installments.
- Fee categories can be renamed or removed while unused; categories referenced by plans or adjustments are locked to preserve historical labels.
- Monetary, physical, mandatory, optional, and candidate-specific requirements. Draft requirements can be edited or removed; published learner obligations retain their history.
- Conflict-aware billing previews and atomic, idempotent publication.
- Learner-specific additions, discounts, sponsorship credits, and waivers. Unposted drafts can be corrected or removed; scholarships are rechecked against the live balance and posted entries remain immutable.
- Chronological learner statements with running balances and CSV export.
- Payment recording, allocations, receipt views, arrears, statement reconciliation, and collections reporting.
- Former learners with unpaid balances remain searchable and collectible without being counted as active enrollment; the desk blocks excess or unallocated credit and requires controlled prior-balance carry-forward.
- Immutable ledger controls, tenant-aware row-level security, and financial audit events.
- Owner-controlled retention policy setup with a versioned approval record, clear learner-review safeguards, and no automatic deletion; the school supplies its approved period and lawful basis.
- School audit register with full event identifiers, reproducible private SHA-256 fingerprints, older-event loading, and one-click Testnet explorer links for related confirmed Stellar donations. An audit fingerprint is not a Stellar transaction or an on-chain anchor; reversed school credits remain labeled separately from the original transfer.
- Anonymous Harambee Support campaigns backed by verified learner obligations.
- Guardian invitations, scoped consent, learner-assent handling, and consent withdrawal.
- Optional privacy-minimized Gemma review with mandatory human publication approval.
- Public campaign discovery, pledge tracking, verified settlement posting, and redacted outcomes.
- Optional Stellar testnet checkout: Varial (formerly Freighter) connects in the browser and signs directly, or a wallet supporting testnet native XLM and text memos can send the exact payment. The donor can ask the app to find the matching transaction instead of copying a hash; the server independently verifies proof before posting the school receipt, learner credit, and campaign progress.

### Deferred

The following areas remain outside the active product:

- General sponsor and programme administration.
- Production custody, escrow, or token settlement.
- Academic grading, attendance, teaching, payroll, and procurement.
- Automated SMS, WhatsApp, SchoolPay, bank, and mobile-money integrations.
- Direct custody of school funds.

Some deferred screens and prototypes remain in the repository as design and migration references. They must not be treated as production functionality.

## How the system works

### Bursar workflow

```text
Create institution
  -> Configure classes and streams
  -> Open an academic period
  -> Register or import learners
  -> Configure fees and requirements
  -> Preview and publish learner bills
  -> Receive and allocate payments
  -> Issue receipts
  -> Reconcile provider and bank records
  -> Follow up arrears
  -> Produce accountability reports
  -> Close the period and carry balances forward
```

The payment desk uses the same cross-term balance as the learner statement.
If an earlier balance has not yet been carried into the selected term, the desk
shows the full amount but pauses new receipts for that learner and directs staff
to Academic periods. The bursar completes the controlled carry-forward before
allocating a payment; this keeps the receipt and term ledger in agreement.
Use **Channels** on the payment desk to edit a method's display name or
reference rule. Deactivate a method instead of deleting it: old receipts remain
traceable, but staff cannot select it for new payments. Reactivate it there
when the school resumes using it.

For a same-term class or stream change, open the learner profile and select
**Move learner**. Choose the destination, review the existing balance and
posted fees and requirements, enter the approved reason, and confirm. The move
does not erase old charges or automatically add new-class charges. The bursar
reviews any needed fee or requirement difference separately; the learner
profile records the original and new placement, reason, account balance, and
actor. First-time placement still assigns an already published whole-class
fee and applicable published requirements once. Deploy the latest database
migration before using the reviewed movement flow on a hosted school.

For a new term or year, the bursar closes the source period, carries its
balance forward, reviews every learner's continuation or promotion, and
publishes the destination period's fees and requirements before applying
rollover. Placed learners receive only the new period's published whole-class
fee and applicable published requirements; draft or targeted exceptions need
separate review. Prior-period charges and payments remain in their original
ledger, and the carried balance is a distinct destination entry. A transfer
between linked school sections follows the same destination-billing rule:
the receiving bursar confirms the class, stream, residence and period; the
source section retains its own finance history.

### Harambee Support workflow

```text
School identifies a real overdue obligation
  -> School privately refers the learner
  -> Verified guardian reviews the privacy notice
  -> Guardian gives or declines scoped consent
  -> Capable learner's view is recorded
  -> Private case is reviewed by the school
  -> Owner approves anonymous publication
  -> Donor pays through a school-verified payment destination
  -> School independently confirms settlement against the provider reference
  -> Payment, allocation, ledger credit, receipt, and audit event post together
  -> Donor and guardian receive privacy-safe status and outcome information
```

### Stellar testnet donation demo

Follow [the controlled demo checklist](docs/STELLAR_DEMO.md) before enabling
the feature against any hosted school database.

The school owner registers a dedicated Stellar testnet G-address under Support
payment destinations, confirms that the institution controls it, and activates
the account on Testnet before donors can prepare a checkout. An unfunded or
nonexistent Testnet school account is rejected before wallet signing.
With `STELLAR_TESTNET_ENABLED=true`, a donor can connect Varial on testnet
or use another wallet that supports Stellar Testnet native-XLM payments with
a text memo. The server issues a 30-minute checkout with an exact XLM amount
and anonymous memo. An external-wallet donor sends that exact payment, then
asks the app to find the matching testnet transfer; entering the transaction
hash remains a fallback. After either wallet submits, the server checks the
official Horizon testnet passphrase, transaction success, one native payment,
sender, recipient, amount, memo, and time window. Only verified proof posts
the official receipt and learner-ledger credit; the public progress bar reads
that verified ledger-backed total. Confirmation retries are idempotent.

This is **testnet only**. The fixed quote is for demonstration, not an exchange
rate or real-money price. Test XLM has no monetary value. Do not fund or deploy
this as a production donation rail without a regulated settlement model,
independent security review, live FX controls, wallet-ownership proof, and
an operational recovery process for payments sent but not immediately posted.

Campaign money must never be sent to a guardian or learner. A target cannot exceed the associated live obligation, pending pledges do not count as funded, and public responses must not expose learner or guardian identity.

## Architecture

```text
                           +----------------------+
                           | Supabase Auth        |
                           | email, Google, JWT   |
                           +----------+-----------+
                                      |
+--------------------+      +---------v----------+      +----------------------+
| Next.js web app    +----->+ Server API gateway +----->+ FastAPI application  |
| staff and portals  |      | session forwarding |      | RBAC and workflows   |
+---------+----------+      +--------------------+      +----------+-----------+
          |                                                       |
                                                                  v
                                                    Supabase PostgreSQL
                                                    ledger, RLS, audit
```

### Financial invariants

- PostgreSQL is the authoritative source of school financial truth.
- Money uses exact decimal values; floating-point values are not used for ledger writes.
- Posted financial history is corrected with new reversal or adjustment entries, not deletion.
- Billing publication uses a preview hash and idempotency key to prevent stale or duplicate posting.
- Every school-owned operational record is tenant-scoped.
- Every consequential financial action records an authenticated actor.
- Closed periods reject ordinary enrollment and financial mutations.
- AI may explain, summarize, or flag; it cannot approve publication or mutate finance directly.
- Personally identifiable learner information must never be placed on a public blockchain.

## Technology stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| Web | Next.js 15, React 19, TypeScript | Staff workspace, guardian portal, donor portal, and API gateway |
| Authentication | Supabase Auth and `@supabase/ssr` | Email/password, Google OAuth, server-managed sessions |
| API | FastAPI, Pydantic, SQLAlchemy | Active business workflows and authorization |
| Database | Supabase PostgreSQL | Financial ledger, tenant data, RLS, triggers, and audit evidence |
| Migrations | Alembic | Versioned database changes and security policies |
| AI | Gemma 4 through the Gemini API | Optional, consented, privacy-minimized case review |
| Tooling | pnpm, uv, Ruff, Pytest, ESLint | Reproducible development and verification |

## Repository layout

```text
HarambeeOne/
|- apps/
|  |- web/                 # Active Next.js application
|  - backend/              # Active FastAPI application and Alembic migrations
|- packages/
|  - shared/               # Shared TypeScript vocabulary
|- docs/                   # Roadmap, architecture, security, and integration notes
|- SUPPORT/                # Product documents, diagrams, and brand assets
|- docker-compose.yml      # Optional local PostgreSQL, Redis, and RabbitMQ services
- AGENTS.md                # Mandatory repository working rules
```

## Prerequisites

- Node.js 22 or newer.
- pnpm 9.15 or a compatible pnpm 9 release.
- Python 3.12.
- [uv](https://docs.astral.sh/uv/).
- A Supabase project for authentication and the PostgreSQL database.
- A Google AI Studio API key only when testing the optional Gemma integration.

Redis and RabbitMQ are present in the local Compose file for planned background work, but they are not required by the current request path.

## Local setup

1. Clone the repository and enter the project directory.

   ```bash
   git clone <repository-url> HarambeeOne
   cd HarambeeOne
   ```

2. Create the local environment file.

   ```bash
   cp .env.example .env
   ```

   PowerShell equivalent:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Configure at least these values in `.env`:

   ```dotenv
   API_URL=http://localhost:4101
   NEXT_PUBLIC_SUPABASE_URL=https://PROJECT_REF.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_ME
   SUPABASE_URL=https://PROJECT_REF.supabase.co
   DATABASE_URL=postgresql+psycopg://postgres.PROJECT_REF:PASSWORD@POOLER_HOST:5432/postgres
   MIGRATION_DATABASE_URL=postgresql+psycopg://postgres.PROJECT_REF:PASSWORD@POOLER_HOST:5432/postgres
   ```

   Optional Gemma configuration:

   ```dotenv
   GEMINI_API_KEY=replace-with-a-server-only-key
   GEMMA_MODEL=gemma-4-26b-a4b-it
   ```

   Never expose database credentials, service-role keys, or `GEMINI_API_KEY` through a `NEXT_PUBLIC_*` variable.

4. Install the JavaScript and Python dependencies.

   ```bash
   pnpm install
   uv python install 3.12
   uv sync --directory apps/backend
   ```

5. Apply database migrations.

   ```bash
   pnpm db:migrate
   ```

6. Start the active web and API applications.

   ```bash
   pnpm dev
   ```

   | Service | Address |
   | --- | --- |
   | Web application | <http://localhost:3000> |
   | FastAPI service | <http://localhost:4101> |
   | API documentation | <http://localhost:4101/docs> |
   | Liveness | <http://localhost:4101/health> |
   | Database readiness | <http://localhost:4101/health/readiness> |

## Supabase authentication

Email/password authentication works after the public Supabase URL and publishable key are configured.

To enable Google sign-in:

1. Create a Google OAuth 2.0 web client.
2. Add `http://localhost:3000` as an authorized JavaScript origin.
3. Add `https://PROJECT_REF.supabase.co/auth/v1/callback` as the Google redirect URI.
4. Enable Google in **Supabase Authentication -> Sign In / Providers**.
5. Set the Supabase site URL to `http://localhost:3000`.
6. Add `http://localhost:3000/auth/callback` to the allowed redirect URLs.
7. Add equivalent HTTPS origins and redirects before production deployment.

Authorization is derived from database relationships such as `school_memberships` and verified guardian links. It must never depend on editable Supabase `user_metadata`.

## Useful commands

Run commands from the repository root unless stated otherwise.

```bash
# Start the active web and FastAPI applications
pnpm dev

# Start one application
pnpm dev:web
pnpm dev:api

# Backend tests and lint
pnpm --filter @harambeeone/backend test
pnpm --filter @harambeeone/backend lint

# Frontend lint and production build
pnpm --filter @harambeeone/web lint
pnpm --filter @harambeeone/web build

# Database lifecycle
pnpm db:revision
pnpm db:migrate
pnpm db:seed
```

The backend suite covers the complete bursar journey: tenant authorization, school structure, period lifecycle, learner and guardian registration, controlled billing, targeted requirements, payments and receipts, reconciliation and cash-up, arrears follow-up, reports and exports, closing, carry-forward, rollover, controlled reopening, Support privacy boundaries, Gemma validation, duplicate prevention, and rollback behavior.

## Database verification

Alembic migrations contain the PostgreSQL row-level security policies, private helper functions, constraints, indexes, audit triggers, and immutable-ledger controls. The scripts under `apps/backend/scripts` verify these PostgreSQL-specific guarantees against a configured Supabase database.

Examples:

```bash
uv run --directory apps/backend python scripts/verify_tenant_security.py
uv run --directory apps/backend python scripts/verify_academic_periods.py
uv run --directory apps/backend python scripts/verify_controlled_billing.py
uv run --directory apps/backend python scripts/verify_learner_accounts.py
uv run --directory apps/backend python scripts/verify_portal_roles.py
uv run --directory apps/backend python scripts/verify_support.py
uv run --directory apps/backend python scripts/verify_bursar_completion.py
```

Operational verification scripts may require `SUPABASE_TEST_ACCESS_TOKEN` for a dedicated signed-in test user. Verification scripts use rollback transactions where documented; inspect a script before running it against any shared environment.

## Security and privacy

HarambeeOne handles financial records and children's personal data. Security and privacy are therefore product behavior, not deployment afterthoughts.

- Browser code receives only the Supabase publishable key.
- The API verifies the Supabase session independently.
- Operational authorization is server-derived and tenant-scoped.
- Sensitive tables use PostgreSQL RLS and restricted Data API grants.
- Guardian portal access is created through expiring, hashed, single-use invitations.
- Support publication requires anonymous-publication consent and an acceptable learner-assent state.
- Gemma and cross-border processing require separate consent.
- Public campaign text and model output are checked for learner identifiers.
- Withdrawal stops new fundraising while preserving required financial and audit history.
- Production use requires MFA, secrets management, backup restoration exercises, incident procedures, provider webhook verification, and independent security testing.

Read [Security and privacy](docs/SECURITY.md) and the legal safeguards in the [Support expansion plan](docs/HARAMBEE_SUPPORT_EXPANSION_PLAN.md) before handling real learner information.

## Engineering rules

Before changing code, database objects, configuration, documentation, or interfaces:

1. Read [AGENTS.md](AGENTS.md) and [docs/MVP_ROADMAP.md](docs/MVP_ROADMAP.md) in full.
2. Work on the first incomplete authorized slice unless the user explicitly changes priority.
3. Build a complete vertical workflow, including authorization, audit, loading, empty, error, and success states.
4. Add migrations and indexes instead of manually changing production data.
5. Verify success, validation, tenant isolation, duplicate submission, retry, and rollback behavior.
6. Run the relevant backend tests, lint, frontend checks, production build, and database verification.
7. Update roadmap evidence only when every completion gate passes.
8. Commit one coherent change before beginning another slice.

Funding integrations must preserve the bursar ledger, tenant, audit, and privacy gates.

## Documentation

- [Project guide for school reviewers, donors, developers, and auditors](docs/PROJECT_GUIDE.md)
- [Developer handoff](docs/DEVELOPER_HANDOFF.md)
- [Canonical MVP roadmap](docs/MVP_ROADMAP.md)
- [Harambee Support expansion plan](docs/HARAMBEE_SUPPORT_EXPANSION_PLAN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Security baseline](docs/SECURITY.md)
- [Integration notes](docs/INTEGRATIONS.md)
- [API overview](docs/API_OVERVIEW.md)

The roadmap is authoritative when older product documents or design artifacts describe a broader system.

## License

HarambeeOne is released under the [MIT License](LICENSE).
