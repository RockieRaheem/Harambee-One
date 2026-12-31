# API navigation

The active Python API uses `/api/v1` for school and Support workflows. Its generated OpenAPI contract is at `http://localhost:4101/docs` when running locally. Route definitions and tests are authoritative; this page is a map, not a frozen endpoint inventory. Read the [project guide](PROJECT_GUIDE.md) first for the financial and privacy boundaries.

| Workflow | Main route family | Implementation |
| --- | --- | --- |
| School context, staff and roles | `/api/v1/me/*`, `/api/v1/staff-*` | [`onboarding.py`](../apps/backend/src/harambeeone_api/onboarding.py), [`staff_access.py`](../apps/backend/src/harambeeone_api/staff_access.py) |
| Classes, learners and transfers | `/api/v1/schools/*`, `/api/v1/students/*`, `/api/v1/learner-transfers/*` | [`students.py`](../apps/backend/src/harambeeone_api/students.py), [`learner_transfers.py`](../apps/backend/src/harambeeone_api/learner_transfers.py) |
| Terms, close and rollover | `/api/v1/academic-periods/*`, `/api/v1/learner-rollovers/*` | [`periods.py`](../apps/backend/src/harambeeone_api/periods.py), [`rollover.py`](../apps/backend/src/harambeeone_api/rollover.py) |
| Fees, requirements and billing | `/api/v1/fee-*`, `/api/v1/requirements*`, `/api/v1/billing/*` | [`finance.py`](../apps/backend/src/harambeeone_api/finance.py), [`requirements.py`](../apps/backend/src/harambeeone_api/requirements.py), [`billing.py`](../apps/backend/src/harambeeone_api/billing.py) |
| Receipts and learner statement | `/api/v1/payments*`, `/api/v1/students/{id}/statement` | [`finance.py`](../apps/backend/src/harambeeone_api/finance.py), [`accounts.py`](../apps/backend/src/harambeeone_api/accounts.py) |
| Reconciliation, reports, audit | `/api/v1/reconciliation/*`, `/api/v1/reports/*`, `/api/v1/audit-events/*` | [`reconciliation.py`](../apps/backend/src/harambeeone_api/reconciliation.py), [`reports.py`](../apps/backend/src/harambeeone_api/reports.py), [`audit.py`](../apps/backend/src/harambeeone_api/audit.py) |
| Guardian, donor and campaign | `/api/v1/support/*`, `/api/v1/guardian/*` | [`support.py`](../apps/backend/src/harambeeone_api/support.py), [`portals.py`](../apps/backend/src/harambeeone_api/portals.py) |
| Service integrations | `/api/v1/integrations/*`, `/api/integration/v1/*` | [`integrations.py`](../apps/backend/src/harambeeone_api/integrations.py) |

`/health` is liveness; `/health/readiness` checks database readiness. Health success alone does not prove a signed-in bursar journey or donation.

The web application uses its own same-origin API gateway. Do not call a private FastAPI operation from browser code by exposing server credentials. For permissions and session checks, start with [`auth.py`](../apps/backend/src/harambeeone_api/auth.py). For database rules, inspect the Alembic migrations and [security baseline](SECURITY.md).

The Stellar checkout lives under `/api/v1/support/public/campaigns/{public_code}/stellar-intents`. It is **Testnet-only**; proof verification precedes local ledger credit. A payment “refund” endpoint currently creates only an accounting correction, not an outbound Stellar payment; see [the limitation](PROJECT_GUIDE.md#important-refund-limitation--deferred).
