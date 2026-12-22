'use client';

import {
  getNetwork,
  isConnected,
  requestAccess,
  signTransaction,
} from '@stellar/freighter-api';
import {
  Asset,
  Horizon,
  Memo,
  Networks,
  Operation,
  TransactionBuilder,
} from '@stellar/stellar-sdk';
import { FormEvent, useEffect, useState } from 'react';

type Destination = { id: string; account_reference: string; label: string };
type Intent = {
  public_reference: string;
  sender_address: string;
  recipient_address: string;
  amount_xlm: string;
  memo: string;
  expires_at: string;
  transaction_hash: string | null;
};

const HORIZON = 'https://horizon-testnet.stellar.org';

export default function StellarDonation({
  code,
  destination,
  remaining,
  onConfirmed,
}: {
  code: string;
  destination: Destination;
  remaining: number;
  onConfirmed: (reference: string) => Promise<void>;
}) {
  const [address, setAddress] = useState('');
  const [mode, setMode] = useState<'freighter' | 'external'>('freighter');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [intent, setIntent] = useState<Intent | null>(null);
  const [hash, setHash] = useState('');
  const [signedXdr, setSignedXdr] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [checkoutKey, setCheckoutKey] = useState('');
  const [copied, setCopied] = useState('');
  const storageKey = `harambeeone:stellar-testnet:${code}`;

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(''), 2000);
    } catch {
      setError('Could not copy automatically. Select and copy the value shown.');
    }
  }

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const record = JSON.parse(saved) as {
          intent: Intent; hash: string; signedXdr?: string; mode?: 'freighter' | 'external';
        };
        setIntent(record.intent);
        setHash(record.hash);
        setSignedXdr(record.signedXdr || '');
        setMode(record.mode === 'external' ? 'external' : 'freighter');
      }
    } catch {
      // A private-browsing storage failure must not prevent a new checkout.
    }
  }, [storageKey]);

  async function connect() {
    setError('');
    const installed = await isConnected();
    if (!installed.isConnected) throw new Error('Install Freighter to donate with Stellar.');
    const result = await requestAccess();
    if (result.error || !result.address) throw new Error(result.error?.message || 'Wallet access was denied.');
    const network = await getNetwork();
    if (network.error || network.networkPassphrase !== Networks.TESTNET) {
      throw new Error('Switch Freighter to Stellar testnet before donating.');
    }
    setAddress(result.address);
    return result.address;
  }

  async function confirm(checkout: Intent, digest: string) {
    const response = await fetch(
      `/api/support/campaigns/${encodeURIComponent(code)}/stellar-intents/${encodeURIComponent(checkout.public_reference)}/confirm`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transaction_hash: digest }),
      },
    );
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || 'Transaction has not been verified yet. Retry confirmation.');
    setConfirmed(true);
    window.localStorage.removeItem(storageKey);
    await onConfirmed(checkout.public_reference);
  }

  async function sendWithFreighter(checkout: Intent, wallet: string) {
    const network = await getNetwork();
    if (network.error || network.networkPassphrase !== Networks.TESTNET) {
      throw new Error('Switch Freighter to Stellar testnet before signing.');
    }
    const horizon = new Horizon.Server(HORIZON);
    const account = await horizon.loadAccount(wallet);
    const fee = await horizon.fetchBaseFee();
    const seconds = Math.floor((Date.parse(checkout.expires_at) - Date.now()) / 1000);
    if (seconds < 30) throw new Error('Checkout expired. Start a new checkout.');
    const transaction = new TransactionBuilder(account, {
      fee: String(fee),
      networkPassphrase: Networks.TESTNET,
    })
      .addOperation(Operation.payment({
        destination: checkout.recipient_address,
        asset: Asset.native(),
        amount: checkout.amount_xlm,
      }))
      .addMemo(Memo.text(checkout.memo))
      .setTimeout(seconds)
      .build();
    const signed = await signTransaction(transaction.toXDR(), {
      networkPassphrase: Networks.TESTNET,
      address: wallet,
    });
    if (signed.error || !signed.signedTxXdr) {
      throw new Error(signed.error?.message || 'Wallet signing was cancelled.');
    }
    const signedTransaction = TransactionBuilder.fromXDR(signed.signedTxXdr, Networks.TESTNET);
    const digest = Array.from(signedTransaction.hash())
      .map(byte => byte.toString(16).padStart(2, '0')).join('');
    setHash(digest);
    setSignedXdr(signed.signedTxXdr);
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({ intent: checkout, hash: digest, signedXdr: signed.signedTxXdr, mode: 'freighter' }),
    );
    try {
      await horizon.submitTransaction(signedTransaction);
    } catch {
      // A network timeout may happen after broadcast; the independent proof check decides.
    }
    await confirm(checkout, digest);
  }

  async function resumeFreighter() {
    if (!intent) return;
    setBusy(true);
    setError('');
    try {
      const wallet = address || await connect();
      if (wallet !== intent.sender_address) {
        throw new Error('Connect the same wallet used to prepare this checkout.');
      }
      await sendWithFreighter(intent, wallet);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Wallet signing could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  function startOver() {
    window.localStorage.removeItem(storageKey);
    setIntent(null);
    setHash('');
    setSignedXdr('');
    setCheckoutKey('');
    setError('');
  }

  function correctExternalHash() {
    if (!intent) return;
    setHash('');
    setError('');
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({ intent, hash: '', mode: 'external' }),
    );
  }

  async function donate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const form = new FormData(event.currentTarget);
      const wallet = mode === 'external'
        ? String(form.get('sender_address') || '').trim()
        : address || await connect();
      if (!/^G[A-Z2-7]{55}$/.test(wallet)) {
        throw new Error('Enter your testnet wallet public G-address. Never enter a secret key.');
      }
      const amount = Number(form.get('amount'));
      if (!Number.isInteger(amount) || amount < 1 || amount > remaining) {
        throw new Error('Enter a whole UGX amount within the campaign balance.');
      }
      const key = checkoutKey || crypto.randomUUID();
      setCheckoutKey(key);
      const response = await fetch(
        `/api/support/campaigns/${encodeURIComponent(code)}/stellar-intents`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            payment_destination_id: destination.id,
            sender_address: wallet,
            idempotency_key: key,
            donor_display_name: String(form.get('donor_display_name') || '') || null,
            amount,
          }),
        },
      );
      const checkout = await response.json() as Intent & { detail?: string };
      if (!response.ok) throw new Error(checkout.detail || 'Checkout could not be created.');
      setIntent(checkout);
      window.localStorage.setItem(storageKey, JSON.stringify({ intent: checkout, hash: '', mode }));
      if (mode === 'external') return;
      await sendWithFreighter(checkout, wallet);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Stellar donation could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  async function retry() {
    if (!intent || !hash) return;
    setBusy(true);
    setError('');
    try {
      if (signedXdr && Date.parse(intent.expires_at) > Date.now()) {
        // Re-broadcast the same signed envelope. Its hash cannot create a second payment.
        try {
          const transaction = TransactionBuilder.fromXDR(signedXdr, Networks.TESTNET);
          if (Array.from(transaction.hash()).map(byte => byte.toString(16).padStart(2, '0')).join('') !== hash) {
            throw new Error('Saved transaction does not match the checkout hash.');
          }
          await new Horizon.Server(HORIZON).submitTransaction(transaction);
        } catch (reason) {
          if (reason instanceof Error && reason.message.includes('does not match')) throw reason;
          // Already submitted or a transient network failure; proof verification decides.
        }
      }
      await confirm(intent, hash);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Confirmation is still unavailable.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmExternal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!intent) return;
    const digest = String(new FormData(event.currentTarget).get('transaction_hash') || '').trim();
    if (!/^[0-9a-fA-F]{64}$/.test(digest)) {
      setError('Enter the 64-character transaction hash from your testnet wallet.');
      return;
    }
    setHash(digest);
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({ intent, hash: digest, mode: 'external' }),
    );
    setBusy(true);
    setError('');
    try {
      await confirm(intent, digest);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Confirmation is still unavailable.');
    } finally {
      setBusy(false);
    }
  }

  async function findExternalPayment() {
    if (!intent) return;
    setBusy(true);
    setError('');
    try {
      let page;
      try {
        page = await new Horizon.Server(HORIZON).transactions()
          .forAccount(intent.sender_address).order('desc').limit(100).call();
      } catch {
        throw new Error('Could not reach Stellar Testnet. Wait a moment, then try finding your payment again. Do not send another payment.');
      }
      const payment = page.records.find(record =>
        record.successful &&
        record.source_account === intent.sender_address &&
        record.memo_type === 'text' &&
        record.memo === intent.memo &&
        record.operation_count === 1 &&
        Date.parse(record.created_at) <= Date.parse(intent.expires_at),
      );
      if (!payment) {
        throw new Error('No matching testnet payment is visible yet. Check that your wallet says the transfer succeeded, then try again. You can also enter its transaction hash below.');
      }
      setHash(payment.hash);
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({ intent, hash: payment.hash, mode: 'external' }),
      );
      await confirm(intent, payment.hash);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not find the testnet payment. Try again or enter its hash below.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="stellar-checkout" aria-labelledby="stellar-checkout-title">
      <header className="stellar-checkout-header">
        <span className="stellar-network"><span aria-hidden="true" /> Stellar Testnet</span>
        <h3 id="stellar-checkout-title">Donate with test XLM</h3>
        <p>Send directly to the verified school wallet. Test XLM has no cash value; do not send real funds.</p>
      </header>
      <div className="stellar-address">
        <span>Verified school wallet</span>
        <div><code>{destination.account_reference}</code><button type="button" onClick={() => void copy(destination.account_reference, 'School wallet')}>{copied === 'School wallet' ? 'Copied' : 'Copy'}</button></div>
      </div>
      <p className="stellar-key-note">Your wallet signs the payment. HarambeeOne never asks for your secret key or recovery phrase.</p>
      {!intent && (
        <div className="stellar-wallet-choice" role="group" aria-label="Choose your wallet">
          <button type="button" aria-pressed={mode === 'freighter'} onClick={() => setMode('freighter')}>Freighter</button>
          <button type="button" aria-pressed={mode === 'external'} onClick={() => setMode('external')}>Other wallet</button>
        </div>
      )}
      {mode === 'freighter' && !address && !intent && <button type="button" onClick={() => { void connect().catch(reason => setError(reason instanceof Error ? reason.message : 'Wallet connection failed.')); }}>Connect Freighter</button>}
      {mode === 'freighter' && address && <div className="stellar-connected"><span>Connected wallet</span><code>{address}</code></div>}
      {intent && mode === 'freighter' && !hash && !confirmed && (
        <div className="stellar-pending">
          <h4>Checkout ready to sign</h4>
          <p>{Date.parse(intent.expires_at) <= Date.now() ? 'This checkout has expired. Start a new one before sending funds.' : 'Use the same wallet to complete this payment. If you cancelled the prompt, you can try again without creating another checkout.'}</p>
          {Date.parse(intent.expires_at) > Date.now()
            ? <button type="button" disabled={busy} onClick={() => void resumeFreighter()}>{busy ? 'Opening wallet…' : 'Continue in Freighter'}</button>
            : <button type="button" onClick={startOver}>Start a new checkout</button>}
        </div>
      )}
      {!confirmed && !intent && (
        <form className="stellar-form" onSubmit={donate}>
          <p>{mode === 'external'
            ? 'Use a wallet that can send native XLM on Stellar Testnet with a text memo. Copy its public G-address from the wallet’s Receive or Account screen.'
            : 'Connect a Testnet Freighter wallet with enough test XLM. Freighter will show the payment for you to approve.'} Need test XLM? <a href="https://lab.stellar.org/account/fund" target="_blank" rel="noopener noreferrer">Use Stellar Lab’s testnet funding page</a>.</p>
          {mode === 'external' && <label>Your testnet wallet public G-address
            <input name="sender_address" autoComplete="off" minLength={56} maxLength={56} required />
          </label>}
          <label>Donation amount (UGX equivalent)
            <input name="amount" type="number" min="1" max={remaining} step="1" required />
          </label>
          <label>Name shown to school (optional)
            <input name="donor_display_name" maxLength={100} />
          </label>
          <button disabled={busy || remaining <= 0}>
            {busy ? 'Preparing checkout…' : mode === 'external' ? 'Get exact testnet payment details' : 'Donate test XLM with Freighter'}
          </button>
        </form>
      )}
      {intent && mode === 'external' && !hash && !confirmed && (
        <div className="stellar-manual">
          <h4>Step 1 · Send the test payment</h4>
          <p>Open your testnet wallet. Send one native XLM payment using the exact details below before {new Date(intent.expires_at).toLocaleString()}.</p>
          {Date.parse(intent.expires_at) <= Date.now() && (
            <div className="stellar-pending" role="status">
              <p>This checkout has expired. If you have not sent the payment, start a new checkout. If you sent it before expiry, find and verify it below.</p>
              <button type="button" onClick={startOver}>Start a new checkout</button>
            </div>
          )}
          <dl>
            {[
              ['From wallet', intent.sender_address],
              ['To school wallet', intent.recipient_address],
              ['Amount', `${intent.amount_xlm} XLM`],
              ['Text memo', intent.memo],
            ].map(([label, value]) => (
              <div key={label}><dt>{label}</dt><dd><code>{value}</code><button type="button" onClick={() => void copy(value, label)}>{copied === label ? 'Copied' : 'Copy'}</button></dd></div>
            ))}
          </dl>
          <p>Check the network, destination, amount and text memo before approving. Do not send a second payment if verification is delayed.</p>
          <h4>Step 2 · Confirm your donation</h4>
          <p>Once your wallet says the payment succeeded, select this button. We will look for the matching testnet transfer and verify it securely. No transaction hash is needed.</p>
          <button type="button" disabled={busy} onClick={() => void findExternalPayment()}>{busy ? 'Looking for your payment…' : 'I sent the payment · Find and verify it'}</button>
          <details className="stellar-hash-fallback">
            <summary>Have a transaction hash? Enter it manually</summary>
            <p>Find the 64-character transaction ID in your wallet activity or <a href={`https://stellar.expert/explorer/testnet/account/${intent.sender_address}`} target="_blank" rel="noopener noreferrer">testnet wallet history</a>. It is not your G-address or the memo.</p>
            <form className="stellar-form" onSubmit={confirmExternal}>
              <label>Testnet transaction hash
                <input name="transaction_hash" defaultValue={hash} minLength={64} maxLength={64} required autoComplete="off" placeholder="Paste the hash after sending" />
              </label>
              <button disabled={busy}>{busy ? 'Verifying…' : 'Verify with transaction hash'}</button>
            </form>
          </details>
        </div>
      )}
      {intent && hash && !confirmed && (
        <div className="stellar-pending" role="status">
          <p>Verification pending. Retry the same transaction hash; do not pay twice.</p>
          <code>{hash}</code>
          <a
            href={`https://stellar.expert/explorer/testnet/tx/${hash}`}
            target="_blank"
            rel="noopener noreferrer"
          >Check testnet transaction</a>
          <button type="button" disabled={busy} onClick={() => { void retry(); }}>
            {busy ? 'Checking…' : 'Retry verification'}
          </button>
          {mode === 'external' && <button type="button" disabled={busy} onClick={correctExternalHash}>Find payment again or correct hash</button>}
        </div>
      )}
      {confirmed && <p className="stellar-success" role="status">Verified on Stellar testnet. The campaign total and school ledger were updated.</p>}
      {error && <p role="alert" className="support-inline-error">{error}</p>}
      {mode === 'freighter' && <a href="https://freighter.app/" target="_blank" rel="noopener noreferrer">Get Freighter</a>}
    </section>
  );
}
