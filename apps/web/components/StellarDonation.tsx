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
  const storageKey = `harambeeone:stellar-testnet:${code}`;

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
        JSON.stringify({ intent: checkout, hash: digest, signedXdr: signed.signedTxXdr, mode }),
      );
      try {
        await horizon.submitTransaction(signedTransaction);
      } catch {
        // A network timeout may happen after broadcast; the independent proof check decides.
      }
      await confirm(checkout, digest);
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

  return (
    <section className="payment-instruction">
      <h3>Donate on Stellar testnet</h3>
      <p>This is a testnet demonstration. Test XLM has no cash value; do not send real funds.</p>
      <strong>Verified school wallet: {destination.account_reference}</strong>
      <p>Send directly from a testnet-capable wallet. HarambeeOne never sees your secret key.</p>
      {!intent && (
        <div>
          <button type="button" aria-pressed={mode === 'freighter'} onClick={() => setMode('freighter')}>Freighter checkout</button>
          <button type="button" aria-pressed={mode === 'external'} onClick={() => setMode('external')}>Use another wallet</button>
        </div>
      )}
      {mode === 'freighter' && !address && !intent && <button type="button" onClick={() => { void connect().catch(reason => setError(reason instanceof Error ? reason.message : 'Wallet connection failed.')); }}>Connect Freighter</button>}
      {mode === 'freighter' && address && <small>Connected: {address}</small>}
      {!confirmed && !intent && (
        <form onSubmit={donate}>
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
      {intent && mode === 'external' && !confirmed && (
        <div>
          <p>In your testnet-capable wallet, send one native XLM payment with these exact details before {new Date(intent.expires_at).toLocaleString()}:</p>
          <p>From: <code>{intent.sender_address}</code></p>
          <p>To: <code>{intent.recipient_address}</code></p>
          <p>Amount: <strong>{intent.amount_xlm} XLM</strong></p>
          <p>Text memo: <code>{intent.memo}</code></p>
          <p>Check the network, destination, amount and memo before approving. Do not send a second payment if verification is delayed.</p>
          <form onSubmit={confirmExternal}>
            <label>Testnet transaction hash
              <input name="transaction_hash" defaultValue={hash} minLength={64} maxLength={64} required autoComplete="off" />
            </label>
            <button disabled={busy}>{busy ? 'Verifying…' : 'Verify my payment'}</button>
          </form>
        </div>
      )}
      {intent && hash && !confirmed && (
        <div>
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
        </div>
      )}
      {confirmed && <p>Verified on Stellar testnet. The campaign total and school ledger were updated.</p>}
      {error && <p role="alert" className="support-inline-error">{error}</p>}
      {mode === 'freighter' && <a href="https://freighter.app/" target="_blank" rel="noopener noreferrer">Get Freighter</a>}
    </section>
  );
}
