// Read-only check. Works even after transaction history expires, as long as
// the Testnet instance and its code remain available to the RPC server.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { rpc } from '@stellar/stellar-sdk';
import record from '../contracts/supplier/testnet.json' with { type: 'json' };
import report from '../docs/supplier-run/owner.json' with { type: 'json' };

assert.equal(report.network, 'Stellar Testnet');
assert.equal(report.supplierPolicy, record.contractId);
const server = new rpc.Server('https://soroban-testnet.stellar.org', { timeout: 30_000 });
const code = await server.getContractWasmByContractId(record.contractId);
const hash = createHash('sha256').update(code).digest('hex');
assert.equal(hash, record.wasmSha256, 'The code on Testnet differs from the deployment record');
console.log('Verified supplier policy', record.contractId, 'on Stellar Testnet');
console.log(code.byteLength, 'bytes, SHA-256', hash);
if (process.argv.includes('--local')) {
  const local = await readFile(
    new URL(
      '../contracts/supplier/target/wasm32v1-none/release/aala_supplier.wasm',
      import.meta.url,
    ),
  );
  assert.ok(
    local.equals(code),
    'Local Wasm differs from deployed code. Check the recorded build tools and dependency lock.',
  );
  console.log('Local build and deployed code are identical.');
}
