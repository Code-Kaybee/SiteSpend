import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Address,
  Asset,
  Networks,
  StrKey,
  TransactionBuilder,
  scValToNative,
  xdr,
} from '@stellar/stellar-sdk';
import { limitDiagnostic } from '../src/diagnostics.ts';
import envelopes from '../docs/run/envelopes.json' with { type: 'json' };
import ledgers from '../docs/run/confirmed.json' with { type: 'json' };
import owner from '../docs/run/owner.json' with { type: 'json' };
import worker from '../docs/run/worker.json' with { type: 'json' };

const entries = Object.entries(ledgers).sort((a, b) => a[1] - b[1]);
const [deploy, fund, grant, payment, revoke] = entries.map(([hash]) => hash);
const policy = 'CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5';
const native = Asset.native().contractId(Networks.TESTNET);
function operation(hash) {
  const tx = TransactionBuilder.fromXdr(envelopes[hash], Networks.TESTNET);
  assert.equal(xdr.encodeBytes(tx.hash(), 'hex'), hash);
  assert.equal(tx.operations.length, 1);
  return tx.operations[0];
}
function call(hash, contract, name, rule) {
  const { func, auth } = operation(hash);
  assert.equal(func.type, 'hostFunctionTypeInvokeContract');
  const invocation = func.invokeContract;
  assert.equal(Address.fromScAddress(invocation.contractAddress).toString(), contract);
  assert.equal(invocation.functionName.toString(), name);
  if (rule !== undefined) {
    assert.equal(auth.length, 1);
    const credentials = auth[0].credentials.addressV2;
    assert.equal(Address.fromScAddress(credentials.address).toString(), owner.ownerAccount);
    assert.deepEqual(scValToNative(credentials.signature).context_rule_ids, [rule]);
  }
  return invocation.args.map((arg) => scValToNative(arg));
}

test('the five archived Testnet envelopes match the displayed hashes and account', () => {
  assert.equal(entries.length, 5);
  assert.deepEqual(Object.keys(envelopes).sort(), Object.keys(ledgers).sort());
  for (const [hash] of entries) operation(hash);
  assert.equal(operation(deploy).func.type, 'hostFunctionTypeCreateContractV2');
  assert.equal(call(fund, native, 'transfer')[1], owner.ownerAccount);
  assert.deepEqual(
    owner.events.map((event) => event.hash),
    [revoke, payment, grant],
  );
});

test('the owner granted a 5 XLM limit to the displayed worker and removed that rule', () => {
  const [context, job, expiry, signers, policies] = call(
    grant,
    owner.ownerAccount,
    'add_context_rule',
    0,
  );
  assert.deepEqual(context, ['CallContract', native]);
  assert.equal(job, owner.job);
  assert.equal(expiry, owner.validThroughLedger);
  assert.equal(signers.length, 1);
  assert.equal(StrKey.encodeEd25519PublicKey(signers[0][2]), worker.workerPublicKey);
  assert.equal(worker.workerPublicKey, owner.workerPublicKey);
  assert.equal(policies[policy].spending_limit, 50000000n);
  assert.ok(policies[policy].period_ledgers > expiry - ledgers[grant]);
  assert.deepEqual(call(revoke, owner.ownerAccount, 'remove_context_rule', 0), [owner.ruleId]);
  assert.ok(ledgers[revoke] < expiry);
});

test('the reports agree with the 3 XLM worker transfer and the simulation diagnostic', () => {
  const paid = worker.events.find((e) => e.kind === 'payment');
  const denied = worker.events.find((e) => e.kind === 'blocked');
  assert.deepEqual(call(payment, native, 'transfer', worker.ruleId), [
    owner.ownerAccount,
    paid.recipient,
    30000000n,
  ]);
  assert.equal(paid.hash, payment);
  assert.equal(denied.hash, undefined);
  assert.equal(denied.denial.code, 3221);
  const event = xdr.DiagnosticEvent.fromXdr(denied.denial.diagnosticXdr, 'base64');
  assert.equal(limitDiagnostic([event], policy), event);
  assert.ok(ledgers[payment] <= denied.denial.ledger && denied.denial.ledger < ledgers[revoke]);
  for (const report of [owner, worker]) {
    assert.deepEqual([report.capXLM, report.spentXLM, report.unusedXLM], [5, 3, 2]);
    assert.equal(report.events.find((e) => e.kind === 'payment').recipient, paid.recipient);
    assert.equal(report.ownerAccount, owner.ownerAccount);
    assert.equal(report.ruleId, 1);
  }
});
