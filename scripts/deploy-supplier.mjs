// Explicit opt-in only. Publishes a fresh supplier policy on Stellar Testnet.
// Uses a throwaway fee payer, never reads or writes an identity or a signing key.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import assert from 'node:assert/strict';
import {
  Address,
  BASE_FEE,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  rpc,
  scValToNative,
  xdr,
} from '@stellar/stellar-sdk';

const wasm = await readFile(
  new URL('../contracts/supplier/target/wasm32v1-none/release/aala_supplier.wasm', import.meta.url),
);
const wasmHash = createHash('sha256').update(wasm).digest();
const server = new rpc.Server('https://soroban-testnet.stellar.org', { timeout: 30_000 });
const payer = Keypair.random();
const address = payer.publicKey();
const funding = await fetch('https://friendbot.stellar.org?addr=' + address, {
  signal: AbortSignal.timeout(60_000),
});
if (!funding.ok) throw new Error('Testnet faucet unavailable (HTTP ' + funding.status + ')');

async function submit(operation) {
  const tx = new TransactionBuilder(await server.getAccount(address), {
    networkPassphrase: Networks.TESTNET,
    fee: BASE_FEE,
  })
    .addOperation(operation)
    .setTimeout(90)
    .build();
  const prepared = await server.prepareTransaction(tx);
  prepared.sign(payer);
  const hash = xdr.encodeBytes(prepared.hash(), 'hex');
  const sent = await server.sendTransaction(prepared);
  if (sent.status !== 'PENDING' && sent.status !== 'DUPLICATE')
    throw new Error('Submission status ' + sent.status + ' for ' + hash);
  console.error('Submitted ' + hash);
  const receipt = await server.pollTransaction(hash, { attempts: 15 });
  assert.equal(receipt.status, 'SUCCESS');
  assert.equal(receipt.txHash, hash);
  return { hash, ledger: receipt.ledger, value: scValToNative(receipt.returnValue) };
}

await wait(1500);
const upload = await submit(Operation.uploadContractWasm({ wasm }));
assert.equal(xdr.encodeBytes(upload.value, 'hex'), wasmHash.toString('hex'));
const creation = await submit(
  Operation.createCustomContract({ address: Address.fromString(address), wasmHash }),
);
const contractId = creation.value;
const { executable } = await server.getContractInstance(contractId);
assert.equal(xdr.encodeBytes(executable.wasmHash.toBytes(), 'hex'), wasmHash.toString('hex'));
console.log(
  JSON.stringify(
    {
      network: 'Stellar Testnet',
      contractId,
      wasmSha256: wasmHash.toString('hex'),
      upload: { hash: upload.hash, ledger: upload.ledger },
      deployment: { hash: creation.hash, ledger: creation.ledger },
    },
    null,
    2,
  ),
);
