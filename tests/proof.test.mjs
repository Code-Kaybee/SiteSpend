import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  Address,
  Asset,
  Networks,
  StrKey,
  TransactionBuilder,
  hash as sha256,
  scValToNative,
  xdr,
} from '@stellar/stellar-sdk';
import { limitDiagnostic, supplierDiagnostic } from '../src/diagnostics.ts';
import deployment from '../contracts/supplier/testnet.json' with { type: 'json' };

const spendingPolicy = 'CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5';
const passkeyVerifier = 'CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F';
const workerVerifier = 'CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4';
const native = Asset.native().contractId(Networks.TESTNET);
const amount = 30_000_000n;

function args(call, contract, name) {
  assert.equal(Address.fromScAddress(call.contractAddress).toString(), contract);
  assert.equal(call.functionName.toString(), name);
  if (name === 'transfer') {
    assert.deepEqual(
      call.args.map((arg) => arg.type),
      ['scvAddress', 'scvAddress', 'scvI128'],
    );
  }
  return call.args.map((arg) => scValToNative(arg));
}

function inspectRun(directory, supplierPolicy) {
  function read(file) {
    const source = new URL(`../docs/${directory}/${file}.json`, import.meta.url);
    return JSON.parse(readFileSync(source, 'utf8'));
  }
  const owner = read('owner');
  const worker = read('worker');
  const ledgers = read('confirmed');
  const envelopes = read('envelopes');
  const hashes = Object.keys(ledgers).sort((a, b) => ledgers[a] - ledgers[b]);
  const [deploy, fund, grant, payment, revoke] = hashes;

  function operation(hash) {
    const tx = TransactionBuilder.fromXdr(envelopes[hash], Networks.TESTNET);
    assert.equal(xdr.encodeBytes(tx.hash(), 'hex'), hash);
    assert.equal(tx.operations.length, 1);
    return tx.operations[0];
  }

  function call(hash, contract, name, rule) {
    const { func, auth } = operation(hash);
    assert.equal(func.type, 'hostFunctionTypeInvokeContract');
    if (rule !== undefined) {
      assert.equal(auth.length, 1);
      const { rootInvocation, credentials } = auth[0];
      assert.equal(
        rootInvocation.function.contractFn.toXdr('base64'),
        func.invokeContract.toXdr('base64'),
      );
      assert.equal(rootInvocation.subInvocations.length, 0);
      const { address, signature } = credentials.addressV2;
      assert.equal(Address.fromScAddress(address).toString(), owner.ownerAccount);
      assert.deepEqual(scValToNative(signature).context_rule_ids, [rule]);
    }
    return args(func.invokeContract, contract, name);
  }

  // Check the signer encoded in each authorization against the one installed
  // on the account or rule. Only a live receipt confirms successful execution.
  function checkSigner(hash, expected) {
    const signature = operation(hash).auth[0].credentials.addressV2.signature;
    const signers = signature.map.find(({ key }) => scValToNative(key) === 'signers').val.map;
    assert.equal(signers.length, 1);
    assert.equal(signers[0].key.toXdr('base64'), expected.toXdr('base64'));
  }

  test('five Testnet envelopes match their recorded hashes and owner', () => {
    assert.equal(hashes.length, 5);
    assert.deepEqual(Object.keys(envelopes).sort(), Object.keys(ledgers).sort());
    for (const hash of hashes) operation(hash);
    const { func } = operation(deploy);
    assert.equal(func.type, 'hostFunctionTypeCreateContractV2');
    const { contractIdPreimage, constructorArgs } = func.createContractV2;
    const preimage = xdr.HashIdPreimage.envelopeTypeContractId(
      new xdr.HashIdPreimageContractId({
        networkId: sha256(Buffer.from(Networks.TESTNET)),
        contractIdPreimage,
      }),
    );
    assert.equal(StrKey.encodeContract(sha256(preimage.toXdr())), owner.ownerAccount);
    assert.equal(constructorArgs[0].vec.length, 1);
    const [passkey] = constructorArgs[0].vec;
    assert.deepEqual(scValToNative(passkey).slice(0, 2), ['External', passkeyVerifier]);
    checkSigner(grant, passkey);
    checkSigner(revoke, passkey);
    const [, recipient, funds] = call(fund, native, 'transfer');
    assert.equal(recipient, owner.ownerAccount);
    assert.ok(funds >= 50_000_000n);
    assert.deepEqual(
      owner.events.map((e) => e.hash),
      [revoke, payment, grant],
    );
    assert.equal(owner.status, 'Revoked');
    assert.ok(Number.isFinite(Date.parse(owner.generatedAt)));
  });

  test('the grant binds the worker, token, policies and expiry to the rule the owner revoked', () => {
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
    const [[kind, verifier, publicKey]] = signers;
    assert.equal(kind, 'External');
    assert.equal(verifier, workerVerifier);
    assert.equal(StrKey.encodeEd25519PublicKey(publicKey), worker.workerPublicKey);
    assert.equal(worker.workerPublicKey, owner.workerPublicKey);
    assert.equal(policies[spendingPolicy].spending_limit, 50_000_000n);
    assert.ok(policies[spendingPolicy].period_ledgers > expiry - ledgers[grant]);
    assert.equal(Object.keys(policies).length, supplierPolicy ? 2 : 1);
    if (supplierPolicy) {
      assert.equal(deployment.network, owner.network);
      assert.ok(deployment.deployment.ledger < ledgers[grant]);
      assert.ok(StrKey.isValidContract(supplierPolicy));
      assert.ok(StrKey.isValidEd25519PublicKey(owner.supplier));
      assert.notEqual(owner.supplier, worker.workerPublicKey);
      assert.equal(policies[supplierPolicy], owner.supplier);
      const installed = operation(grant).func.invokeContract.args[4].map;
      const entry = installed.find(({ key }) => scValToNative(key) === supplierPolicy);
      assert.equal(entry.val.type, 'scvAddress');
    }
    assert.deepEqual(call(revoke, owner.ownerAccount, 'remove_context_rule', 0), [owner.ruleId]);
    assert.ok(ledgers[revoke] < expiry);
  });

  test('both reports agree with the single 3 XLM transfer authorized by the worker', () => {
    const [from, to, raw] = call(payment, native, 'transfer', worker.ruleId);
    assert.equal(from, owner.ownerAccount);
    assert.equal(raw, amount);
    if (supplierPolicy) assert.equal(to, owner.supplier);
    const granted = operation(grant).func.invokeContract.args[3].vec[0];
    checkSigner(payment, granted);
    for (const report of [owner, worker]) {
      assert.equal(report.network, 'Stellar Testnet');
      const payments = report.events.filter((e) => e.kind === 'payment');
      assert.equal(payments.length, 1);
      assert.equal(payments[0].hash, payment);
      assert.equal(payments[0].amount, 3);
      assert.equal(payments[0].recipient, to);
      assert.deepEqual([report.capXLM, report.spentXLM, report.unusedXLM], [5, 3, 2]);
      assert.equal(report.partialReceipts, false);
      assert.equal(report.ownerAccount, owner.ownerAccount);
      assert.equal(report.ruleId, 1);
      assert.equal(report.supplierPolicy, supplierPolicy);
      assert.equal(report.supplier, owner.supplier);
    }
  });

  test('each blocked attempt records its policy diagnostic and no transaction hash', () => {
    const blocked = worker.events.filter((e) => e.kind === 'blocked');
    assert.equal(blocked.length, supplierPolicy ? 2 : 1);
    const paid = worker.events.find((e) => e.kind === 'payment');
    function checkDenial(code, from, until) {
      const attempt = blocked.find((e) => e.denial?.code === code);
      assert.ok(attempt, `Missing simulation with error ${code}`);
      assert.equal(attempt.amount, 3);
      assert.equal(attempt.hash, undefined);
      assert.equal(attempt.explorer, undefined);
      const { denial, recipient } = attempt;
      assert.ok(ledgers[from] <= denial.ledger && denial.ledger < ledgers[until]);
      const diagnostic = xdr.DiagnosticEvent.fromXdr(denial.diagnosticXdr, 'base64');
      assert.equal(diagnostic.inSuccessfulContractCall, false);
      if (code === 4101) {
        assert.equal(supplierDiagnostic([diagnostic], supplierPolicy), diagnostic);
        assert.equal(supplierDiagnostic([diagnostic], spendingPolicy), undefined);
        assert.equal(limitDiagnostic([diagnostic], supplierPolicy), undefined);
        assert.ok(StrKey.isValidEd25519PublicKey(recipient));
        assert.notEqual(recipient, paid.recipient);
        assert.ok(attempt.amount <= owner.capXLM);
      } else {
        assert.equal(limitDiagnostic([diagnostic], spendingPolicy), diagnostic);
        assert.equal(recipient, paid.recipient);
        assert.ok(attempt.amount > owner.unusedXLM);
      }
      if (supplierPolicy) {
        assert.equal(attempt.blockReason, code === 4101 ? 'supplier' : 'budget');
        // The saved call describes the attempted transfer. The diagnostic alone
        // identifies the policy error and does not bind it to these arguments.
        const attempted = xdr.InvokeContractArgs.fromXdr(denial.invocationXdr, 'base64');
        assert.deepEqual(args(attempted, native, 'transfer'), [
          owner.ownerAccount,
          recipient,
          amount,
        ]);
      }
    }
    if (supplierPolicy) checkDenial(4101, grant, payment);
    checkDenial(3221, payment, revoke);
  });
}

describe('Original spending cap demo', () => inspectRun('run'));
describe('Approved supplier demo', () => inspectRun('supplier-run', deployment.contractId));
