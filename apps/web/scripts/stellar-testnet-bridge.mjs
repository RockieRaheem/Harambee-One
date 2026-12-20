// Used only by the opt-in isolated API test. No secret is written or printed.
import { createInterface } from 'node:readline';
import {
  Asset,
  Horizon,
  Keypair,
  Memo,
  Networks,
  Operation,
  TransactionBuilder,
} from '@stellar/stellar-sdk';

const horizon = new Horizon.Server('https://horizon-testnet.stellar.org');
const donor = Keypair.random();
const school = Keypair.random();

async function fund(address) {
  const url = new URL('https://friendbot.stellar.org/');
  url.searchParams.set('addr', address);
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Friendbot returned HTTP ${response.status}`);
}

async function account(address) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      return await horizon.loadAccount(address);
    } catch (error) {
      if (attempt === 19) throw error;
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
}

async function main() {
  await fund(donor.publicKey());
  await fund(school.publicKey());
  await account(school.publicKey());
  const donorAccount = await account(donor.publicKey());
  process.stdout.write(JSON.stringify({
    sender: donor.publicKey(),
    recipient: school.publicKey(),
  }) + '\n');
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of lines) {
    const intent = JSON.parse(line);
    if (
      intent.sender_address !== donor.publicKey() ||
      intent.recipient_address !== school.publicKey() ||
      typeof intent.memo !== 'string' ||
      !intent.memo.startsWith('H1:') ||
      Buffer.byteLength(intent.memo) > 28 ||
      !/^\d+\.\d{7}$/.test(intent.amount_xlm)
    ) throw new Error('Checkout did not match the ephemeral testnet wallets');
    const seconds = Math.floor((Date.parse(intent.expires_at) - Date.now()) / 1000);
    if (seconds < 30) throw new Error('Checkout expired before signing');
    const transaction = new TransactionBuilder(donorAccount, {
      fee: String(await horizon.fetchBaseFee()),
      networkPassphrase: Networks.TESTNET,
    })
      .addOperation(Operation.payment({
        destination: school.publicKey(),
        asset: Asset.native(),
        amount: intent.amount_xlm,
      }))
      .addMemo(Memo.text(intent.memo))
      .setTimeout(seconds)
      .build();
    transaction.sign(donor);
    const result = await horizon.submitTransaction(transaction);
    process.stdout.write(JSON.stringify({ transaction_hash: result.hash }) + '\n');
    return;
  }
  throw new Error('Checkout was not supplied');
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Testnet transfer failed');
  process.exitCode = 1;
});
