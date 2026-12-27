# Stellar testnet donation demo

This is a testnet-only demonstration. Never use real XLM, real school balances,
or real learner identities. The app uses a classic native-XLM payment to a
school-controlled G-address, not a deployed smart contract. Test XLM has no
cash value; the UGX equivalent is a fixed demonstration quote, not FX.

## What has been proven

- `pnpm --filter @harambeeone/web stellar:smoke` funded two ephemeral testnet
  accounts, sent 0.1 test XLM, and independently read the payment from Horizon.
  Keys existed only in process memory and were not printed or saved.
- The backend verifier independently accepted that real transaction's sender,
  destination, amount, memo, transaction status, testnet passphrase, and ledger.
- `RUN_STELLAR_TESTNET_E2E=1` with the focused backend test created an
  isolated in-memory school campaign, sent a matching real testnet transfer,
  and posted one school receipt, learner credit, and campaign-progress update.
- The approved demo-only hosted database reached migration `a0c4e8f9d217`,
  and `scripts/verify_stellar_donations.py` passed its read-only RLS, grant,
  uniqueness, and immutability checks on 2026-12-20. Signed-in school setup
  and an interactive donor-browser payment are still separate acceptance steps.
- The existing Vercel API and web projects were deployed on 2026-12-20. The
  API health and database readiness routes passed; the hosted Support list
  returned HTTP 200. This is deployment evidence, not proof that an actual
  donor wallet completed the browser journey.

## Before touching a hosted database

1. Confirm the configured `DATABASE_URL` and `MIGRATION_DATABASE_URL`
   both target a dedicated, non-production project or an explicitly approved
   demo-only database. Never paste the connection strings into chat or logs.
2. Back up the database, confirm its current Alembic revision is
   `d6b8f3a1c205`, and review the additive migration
   `a0c4e8f9d217_stellar_testnet_donations.py`.
3. Apply `pnpm db:migrate` only to that approved database. Confirm
   `uv --directory apps/backend run --no-sync python -m alembic current`
   reports `a0c4e8f9d217`. Do not enable checkout before this succeeds.
4. Set `STELLAR_TESTNET_ENABLED=true` in the backend environment, keep
   `STELLAR_HORIZON_URL=https://horizon-testnet.stellar.org`, and restart
   the backend. The feature remains disabled by default.

## Wallets and school setup

1. Make two separate wallets/accounts on **Stellar Testnet**: one donor and
   one school. Varial (formerly Freighter) is supported for browser signing. The donor can also
   use any wallet that actually supports Stellar Testnet native XLM payments
   with a text memo. Verify testnet support before choosing a wallet; do not
   assume a wallet's mainnet support implies testnet support. Keep secret
   recovery phrases private.
2. Fund the donor and school public G-addresses with Stellar's
   [official testnet Friendbot](https://friendbot.stellar.org/). The
   [Stellar Lab funding page](https://lab.stellar.org/account/fund) is
   another route. Check both accounts on Horizon before continuing. A
   G-address is not an active Testnet destination until the school account
   exists on Testnet. The school must control the wallet before funding it;
   never send funds to an address whose ownership is uncertain. Checkout
   now refuses an inactive school account before asking the donor to sign.
3. Sign into the demo school as its owner with recent MFA. Under Support
   payment destinations, add the school's **testnet** public G-address,
   set the account name to the exact school name, then verify the destination.
   Independently confirm that the school controls the wallet; an owner click
   alone is not cryptographic proof of ownership.
4. Use an approved, published demo campaign linked to a demo learner with a
   live fee obligation. Do not use a real learner: a verified testnet donation
   posts a UGX-equivalent credit to that learner's account.

## Donor demo and expected evidence

1. Open the public campaign page and record its verified amount and remaining
   target before donating. Use the Stellar testnet panel, not the manual
   payment form.
2. For Varial, switch the extension to **Testnet**, select **Varial · in this browser**,
   click **Connect Varial wallet** and approve the site's request. Confirm your
   public address is shown as connected. Enter a small whole-UGX amount below
   the remaining target, select **Review payment in Varial**, and approve the exact XLM
   payment to the displayed school address. The app includes its anonymous
   checkout memo. Do not hand-enter another payment.
3. For another testnet-capable wallet, select **Another testnet wallet**, enter
   only the donor's public G-address and amount, and select **Continue to payment details**.
   Before its 30-minute deadline, send one native-XLM payment from that exact
   account to the shown school G-address with the exact XLM amount and text
   memo. After the wallet reports success, select **Check my payment**.
   HarambeeOne finds the matching testnet transaction and
   checks its hash independently on the server. If lookup is unavailable,
   expand the manual-hash option and paste the transaction ID from the wallet
   activity or testnet explorer. Never enter a secret key into HarambeeOne.
4. If the payment has not appeared on Testnet yet, wait and select
   **Check my payment** again; do not pay twice. If broadcast or confirmation
   times out after a transaction ID is found, use **Retry verification**. The
   Varial path re-broadcasts the same signed envelope; the external-wallet
   path rechecks the same transaction hash. **Try automatic lookup or correct
   the ID** returns an external-wallet donor to lookup without creating another
   checkout. None of these steps creates a new payment. Check the testnet
   explorer before starting over.
   If the explorer marks the transaction as failed, no donation was made:
   do not retry that transaction hash. Ask the school to activate and verify
   its own Testnet wallet, then prepare a new checkout. The Varial extension
   owns its import popup; HarambeeOne cannot change its layout. If fields are
   clipped, try the extension in a full browser window at default zoom and
   report the popup issue to Varial.
5. After confirmation, the campaign's verified total and progress bar must
   rise by exactly the entered UGX-equivalent amount; pending no longer
   includes it. Tracking the contribution must show the official receipt.
6. In the school workspace, check the same receipt and learner account credit.
   Repeating confirmation must not create another payment or raise the bar
   again. Capture the transaction hash, receipt number, before/after progress,
   and testnet explorer link as demo evidence.

## Safe automated checks

```powershell
pnpm.cmd --filter @harambeeone/web stellar:smoke
uv --directory apps/backend run --no-sync python -m pytest -q
$env:RUN_STELLAR_TESTNET_E2E='1'
uv --directory apps/backend run --no-sync python -m pytest -q tests/test_support.py::test_real_stellar_testnet_payment_updates_isolated_campaign
```

The opt-in E2E test creates throwaway testnet wallets and an in-memory school
database. It never accesses the configured hosted database. It requires
internet access to Friendbot and Horizon and may fail when either service is
rate-limited or temporarily unavailable.
