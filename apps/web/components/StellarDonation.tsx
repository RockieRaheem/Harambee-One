'use client';

import {
  getAddress,
  getNetwork,
  isConnected,
  requestAccess,
  signTransaction,
} from '@stellar/varial-sdk';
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
  const [receiptNo, setReceiptNo] = useState<string | null>(null);
  const [checkoutKey, setCheckoutKey] = useState('');
  const [copied, setCopied] = useState('');
  const storageKey = `harambeeone:stellar-testnet:${code}`;

  function saveCheckout(record: { intent: Intent; hash: string; signedXdr?: string; mode: 'freighter' | 'external' }) {
    try { window.localStorage.setItem(storageKey, JSON.stringify(record)); } catch {
      // Restricted browser storage must not block payment or verification.
    }
  }

  function clearCheckout() {
    try { window.localStorage.removeItem(storageKey); } catch {
      // The verified result remains visible even when storage is unavailable.
    }
  }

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
    if (!installed.isConnected) throw new Error('Varial was not detected in this browser. Unlock the extension, allow it on this site, then refresh the page.');
    const result = await requestAccess();
    if (result.error || !result.address) throw new Error(result.error?.message || 'Unlock Varial and approve this site to connect your wallet.');
    const network = await getNetwork();
    if (network.error || network.networkPassphrase !== Networks.TESTNET) {
      setAddress('');
      throw new Error('Switch Varial to Stellar Testnet, then connect again. Do not use Mainnet funds.');
    }
    setAddress(result.address);
    return result.address;
  }

  async function connectVarial() {
    setBusy(true);
    try { await connect(); } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Varial could not connect. Unlock the extension and try again.');
    } finally { setBusy(false); }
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
    const result = await response.json() as { detail?: string; receipt_no?: string };
    if (!response.ok) throw new Error(result.detail || 'Transaction has not been verified yet. Retry confirmation.');
    setReceiptNo(result.receipt_no || null);
    setConfirmed(true);
    clearCheckout();
    await onConfirmed(checkout.public_reference);
  }

  async function sendWithFreighter(checkout: Intent, wallet: string) {
    const network = await getNetwork();
    if (network.error || network.networkPassphrase !== Networks.TESTNET) {
      throw new Error('Switch Varial to Stellar Testnet before signing.');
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
    const selected = await getAddress();
    if (selected.error || selected.address !== wallet || wallet !== checkout.sender_address) {
      throw new Error('Varial switched accounts. Select the wallet used for this checkout before signing.');
    }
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
    saveCheckout({ intent: checkout, hash: digest, signedXdr: signed.signedTxXdr, mode: 'freighter' });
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
      const wallet = await connect();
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
    clearCheckout();
    setIntent(null);
    setHash('');
    setSignedXdr('');
    setCheckoutKey('');
    setError('');
  }

  function abandonUnsentCheckout() {
    if (window.confirm('Only start a new checkout if you have NOT sent this payment. Already paid? Cancel and use Check my payment instead.')) startOver();
  }

  function correctExternalHash() {
    if (!intent) return;
    setHash('');
    setError('');
    saveCheckout({ intent, hash: '', mode: 'external' });
  }

  async function donate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const form = new FormData(event.currentTarget);
      const wallet = mode === 'external'
        ? String(form.get('sender_address') || '').trim()
        : await connect();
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
      saveCheckout({ intent: checkout, hash: '', mode });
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
    saveCheckout({ intent, hash: digest, mode: 'external' });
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
        throw new Error('We cannot see this payment on Stellar Testnet yet. If your wallet still shows pending, wait a moment. If it says successful, check the network, amount and memo, then try again. Do not send it twice.');
      }
      setHash(payment.hash);
      saveCheckout({ intent, hash: payment.hash, mode: 'external' });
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
        <h3 id="stellar-checkout-title">Make a test donation</h3>
        <p>Choose an amount, pay with your testnet wallet, and see your verified contribution here. Test XLM has no cash value.</p>
      </header>
      <div className="stellar-steps" aria-label="Donation progress">
        <span className={!intent ? 'current' : 'done'}>1 · Choose</span>
        <span className={intent && !confirmed ? 'current' : confirmed ? 'done' : ''}>2 · Pay</span>
        <span className={confirmed ? 'current' : ''}>3 · Verified</span>
      </div>
      {!intent && (
        <>
          <div className="stellar-wallet-choice" role="group" aria-label="Choose your wallet">
            <button type="button" aria-pressed={mode === 'freighter'} onClick={() => { setMode('freighter'); setError(''); }}>Varial · in this browser</button>
            <button type="button" aria-pressed={mode === 'external'} onClick={() => { setMode('external'); setError(''); }}>Another testnet wallet</button>
          </div>
          <p className="stellar-mode-help">{mode === 'freighter'
            ? 'Connect Varial first. It will open again for you to approve the exact payment. No copying needed.'
            : 'Use a wallet that can send testnet XLM with a text memo. We will show exactly what to copy.'}</p>
        </>
      )}
      {!intent && mode === 'freighter' && <div className="stellar-connect-step">
        {address ? <p className="stellar-connected"><span>Varial connected · Stellar Testnet</span><code>{address}</code></p>
          : <button className="stellar-primary" type="button" disabled={busy} onClick={() => void connectVarial()}>{busy ? 'Opening Varial…' : 'Connect Varial wallet'}</button>}
        {address && <button type="button" disabled={busy} onClick={() => void connectVarial()}>Refresh or switch wallet</button>}
      </div>}
      {intent && mode === 'freighter' && !hash && !confirmed && (
        <div className="stellar-pending">
          <h4>Ready in Varial</h4>
          <p>{Date.parse(intent.expires_at) <= Date.now() ? 'This checkout expired. If you did not pay, prepare a new one.' : 'Approve the payment in your wallet. If you closed its prompt, you can reopen the same checkout safely.'}</p>
          {Date.parse(intent.expires_at) > Date.now()
            ? <button className="stellar-primary" type="button" disabled={busy} onClick={() => void resumeFreighter()}>{busy ? 'Opening wallet…' : 'Open Varial again'}</button>
            : <button type="button" onClick={startOver}>Start a new checkout</button>}
          {!hash && <button type="button" disabled={busy} onClick={abandonUnsentCheckout}>I did not pay · use a different wallet</button>}
        </div>
      )}
      {!confirmed && !intent && (
        <form className="stellar-form" onSubmit={donate}>
          {mode === 'external' && <label>Your testnet wallet public G-address
            <input name="sender_address" autoComplete="off" minLength={56} maxLength={56} required placeholder="Copy from your wallet’s Receive screen" />
          </label>}
          <label>Donation amount (UGX equivalent)
            <input name="amount" type="number" min="1" max={remaining} step="1" required />
          </label>
          <details className="stellar-hash-fallback"><summary>Add a name shown to the school (optional)</summary>
            <label>Name shown to school<input name="donor_display_name" maxLength={100} placeholder="Leave blank to donate anonymously" /></label>
          </details>
          <button className="stellar-primary" disabled={busy || remaining <= 0 || (mode === 'freighter' && !address)}>
            {busy ? 'Preparing your donation…' : mode === 'external' ? 'Continue to payment details' : 'Review payment in Varial'}
          </button>
          <p className="stellar-form-help">Need test XLM? <a href="https://lab.stellar.org/account/fund" target="_blank" rel="noopener noreferrer">Fund your testnet wallet</a>. Never use real funds.</p>
        </form>
      )}
      {intent && mode === 'external' && !hash && !confirmed && (
        <div className="stellar-manual">
          <div className="stellar-payment-heading"><div><span>Payment ready</span><h4>Send exactly {intent.amount_xlm} test XLM</h4></div><small>Expires {new Date(intent.expires_at).toLocaleString()}</small></div>
          <p>In the wallet for <strong>{intent.sender_address.slice(0, 6)}…{intent.sender_address.slice(-6)}</strong>, choose Stellar Testnet and send one native XLM payment. Copy both fields below into your wallet.</p>
          <button type="button" disabled={busy} onClick={abandonUnsentCheckout}>That is not my wallet · start again</button>
          {Date.parse(intent.expires_at) <= Date.now() && (
            <div className="stellar-pending" role="status">
              <p>This checkout has expired. If you have not paid, start a new one. If you paid before expiry, check that payment below. Do not pay twice.</p>
              <button type="button" onClick={startOver}>Start a new checkout</button>
            </div>
          )}
          <div className="stellar-payment-fields">
            <div><span>To · verified school wallet</span><code>{intent.recipient_address}</code><button type="button" onClick={() => void copy(intent.recipient_address, 'School wallet')}>{copied === 'School wallet' ? 'Copied' : 'Copy address'}</button></div>
            <div><span>Text memo · required</span><code>{intent.memo}</code><button type="button" onClick={() => void copy(intent.memo, 'Memo')}>{copied === 'Memo' ? 'Copied' : 'Copy memo'}</button></div>
          </div>
          <p className="stellar-safety">Check the amount, school wallet, network and text memo in your wallet before approving. Never send a second payment just because verification is delayed.</p>
          <div className="stellar-confirm-step"><h4>Paid in your wallet?</h4><p>After your wallet reports success, we can find and verify the matching transfer automatically.</p>
            <button className="stellar-primary" type="button" disabled={busy} onClick={() => void findExternalPayment()}>{busy ? 'Checking Stellar Testnet…' : 'Check my payment'}</button>
          </div>
          <details className="stellar-hash-fallback">
            <summary>Payment not found? Other ways to verify</summary>
            <p>If your wallet shows a successful transfer, wait a moment and try checking again. You can also find its 64-character transaction ID in your <a href={`https://stellar.expert/explorer/testnet/account/${intent.sender_address}`} target="_blank" rel="noopener noreferrer">testnet wallet history</a>. It is not your G-address or the memo.</p>
            <form className="stellar-form" onSubmit={confirmExternal}>
              <label>Testnet transaction hash
                <input name="transaction_hash" defaultValue={hash} minLength={64} maxLength={64} required autoComplete="off" placeholder="Paste the hash after sending" />
              </label>
              <button disabled={busy}>{busy ? 'Verifying…' : 'Verify with transaction hash'}</button>
            </form>
          </details>
          {error && <p role="alert" className="support-inline-error">{error}</p>}
        </div>
      )}
      {intent && hash && !confirmed && (
        <div className="stellar-pending" role="status">
          <h4>{error.includes('failed on Stellar Testnet') ? 'Payment failed on Testnet' : 'Transaction found · verification pending'}</h4>
          <p>{error.includes('failed on Stellar Testnet')
            ? 'No XLM reached the school and no donation was recorded. The school must activate its Testnet wallet before you prepare another checkout.'
            : 'We have a transaction ID but have not yet confirmed the school credit. Check the same transaction again; do not send another payment.'}</p>
          <a
            href={`https://stellar.expert/explorer/testnet/tx/${hash}`}
            target="_blank"
            rel="noopener noreferrer"
          >Check testnet transaction</a>
          {error.includes('failed on Stellar Testnet')
            ? <button type="button" onClick={startOver}>Start a new checkout after the school wallet is active</button>
            : <><button type="button" disabled={busy} onClick={() => { void retry(); }}>
                {busy ? 'Checking…' : 'Retry verification'}
              </button>
              {mode === 'external' && <button type="button" disabled={busy} onClick={correctExternalHash}>Try automatic lookup or correct the ID</button>}
              </>}
        </div>
      )}
      {confirmed && intent && <div className="stellar-success" role="status"><strong>Donation verified</strong><p>The school receipt was issued and the campaign progress was updated.</p>{receiptNo && <span>Receipt {receiptNo}</span>}<span>Tracking reference {intent.public_reference}</span>{hash && <a href={`https://stellar.expert/explorer/testnet/tx/${hash}`} target="_blank" rel="noopener noreferrer">View testnet payment</a>}</div>}
      {error && (!intent || mode !== 'external' || !!hash) && <p role="alert" className="support-inline-error">{error}</p>}
      <p className="stellar-key-note">Testnet demonstration only · No real money. Your wallet signs the payment; HarambeeOne never asks for your secret key.</p>
      {!intent && mode === 'freighter' && <a className="stellar-help" href="https://varialwallet.com/" target="_blank" rel="noopener noreferrer">New to Stellar? Get Varial</a>}
    </section>
  );
}
