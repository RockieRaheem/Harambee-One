// Opt-in network check. Keys exist only in this process and are never printed.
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
const friendbot = 'https://friendbot.stellar.org/';
const donor = Keypair.random();
const school = Keypair.random();
const memo = `H1:SMOKE-${Date.now().toString(36)}`;
const amount = '0.1000000';

async function fund(address) {
  const url = new URL(friendbot);
  url.searchParams.set('addr', address);
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) {
    throw new Error(`Friendbot funding failed (HTTP ${response.status})`);
  }
}

async function waitForAccount(address) {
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
  const root = await (await fetch('https://horizon-testnet.stellar.org/', {
    signal: AbortSignal.timeout(15_000),
  })).json();
  if (root.network_passphrase !== Networks.TESTNET) {
    throw new Error('Horizon did not identify the Stellar testnet');
  }
  await fund(donor.publicKey());
  await fund(school.publicKey());
  const donorAccount = await waitForAccount(donor.publicKey());
  await waitForAccount(school.publicKey());
  const transaction = new TransactionBuilder(donorAccount, {
    fee: String(await horizon.fetchBaseFee()),
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(Operation.payment({
      destination: school.publicKey(),
      asset: Asset.native(),
      amount,
    }))
    .addMemo(Memo.text(memo))
    .setTimeout(60)
    .build();
  transaction.sign(donor);
  const submitted = await horizon.submitTransaction(transaction);
  const loaded = await horizon.transactions().transaction(submitted.hash).call();
  const operations = await horizon.operations().forTransaction(submitted.hash).limit(2).call();
  if (
    !loaded.successful ||
    loaded.memo !== memo ||
    loaded.memo_type !== 'text' ||
    operations.records.length !== 1 ||
    operations.records[0].type !== 'payment' ||
    operations.records[0].asset_type !== 'native' ||
    operations.records[0].source_account !== donor.publicKey() ||
    operations.records[0].to !== school.publicKey() ||
    operations.records[0].amount !== amount
  ) {
    throw new Error('Horizon proof did not match the submitted testnet payment');
  }
  console.log(JSON.stringify({
    network: 'testnet',
    donor: donor.publicKey(),
    school: school.publicKey(),
    amount_xlm: amount,
    memo,
    transaction_hash: submitted.hash,
  }, null, 2));
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Stellar smoke test failed');
  process.exitCode = 1;
});
