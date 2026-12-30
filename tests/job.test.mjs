import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import {
  demoPayment,
  format,
  isExpired,
  liveJob,
  parseAmount,
  partialReceipts,
  record,
  remaining,
  seedDemo,
  startDemo,
  status,
  timeLeft,
  units,
  withSettledPayments,
} from '../src/job.ts';

const now = Date.UTC(2026, 11, 26, 9);
beforeEach((t) => t.mock.method(Date, 'now', () => now));

const setup = {
  name: 'Supply run',
  supplier: 'Yaba Plumbing Supply',
  workerName: 'Tunde',
  worker: '',
  budget: 5,
  durationMinutes: 60,
};
const rule = {
  id: 7,
  worker: 'worker-a',
  name: setup.name,
  supplier: setup.supplier,
  budget: setup.budget,
  spent: 0,
  validUntil: 120,
  ledger: 100,
  expired: false,
  canSign: true,
};
const purchase = (amount) => ({
  amount,
  recipient: 'Yaba Plumbing Supply',
  note: 'Fittings',
});

test('XLM input preserves a single stroop and accepts the upper bound', () => {
  assert.equal(units(parseAmount(' .0000001 ')), 1);
  assert.equal(units(parseAmount('0.1234567')), 1_234_567);
  assert.equal(format(parseAmount('1234.0000001')), '1,234.0000001');
  assert.equal(parseAmount('1000000'), 1_000_000);
});

test('invalid input cannot be rounded into an authorized amount', () => {
  for (const text of [
    '',
    ' ',
    '0',
    '-1',
    '0.00000001',
    '1.23456789',
    '1000000.0000001',
    '1e2',
    '0x10',
    '1,000',
    'NaN',
    'Infinity',
    '1 XLM',
  ]) {
    assert.throws(() => parseAmount(text), /amount/i, JSON.stringify(text));
  }
});

test('one 3 XLM payment succeeds across three attempts on the 5 XLM job', () => {
  const job = seedDemo();
  assert.equal(job.name, 'Yaba Heights');
  assert.equal(job.budget, 5);
  assert.equal(job.supplier, setup.supplier);
  const wrong = demoPayment(job, { ...purchase(3), recipient: 'Eko Building Supplies' });
  assert.equal(wrong.events[0].kind, 'blocked');
  assert.equal(wrong.events[0].blockReason, 'supplier');
  assert.equal(wrong.events[0].hash, undefined);
  assert.equal(remaining(wrong), 5);
  const paid = demoPayment(wrong, purchase(3));
  assert.equal(paid.events[0].kind, 'payment');
  assert.equal(remaining(paid), 2);
  const denied = demoPayment(paid, purchase(3));
  assert.equal(denied.events[0].kind, 'blocked');
  assert.equal(denied.events[0].blockReason, 'budget');
  assert.equal(denied.events[0].hash, undefined);
  assert.equal(denied.spent, 3);
  assert.equal(remaining(denied), 2);
  assert.equal(partialReceipts(denied), false);
  assert.equal(job.spent, 0);
  assert.equal(job.events.length, 1);
});

test('new simulated jobs require a known supplier', () => {
  for (const supplier of [undefined, '', 'Unknown']) {
    assert.throws(() => startDemo({ ...setup, supplier }), /approved supplier/);
  }
});

test('cumulative spending accepts the last stroop and rejects the next one', () => {
  const job = startDemo({ ...setup, budget: 0.3 });
  const first = demoPayment(job, purchase(0.1));
  const over = demoPayment(first, purchase(0.2000001));
  assert.equal(over.events[0].kind, 'blocked');
  assert.equal(remaining(over), 0.2);
  const exact = demoPayment(over, purchase(0.2));
  assert.equal(exact.spent, 0.3);
  assert.equal(remaining(exact), 0);
  const denied = demoPayment(exact, purchase(0.0000001));
  assert.equal(denied.events[0].kind, 'blocked');
  assert.equal(denied.spent, exact.spent);
  assert.equal(partialReceipts(denied), false);
});

test('payment handler rejects invalid numeric amounts even without form validation', () => {
  const job = startDemo(setup);
  for (const amount of [0, -1, NaN, Infinity, 0.00000001, 1_000_002]) {
    assert.throws(() => demoPayment(job, purchase(amount)), Error, String(amount));
  }
  assert.equal(job.spent, 0);
  assert.equal(job.events.length, 1);
});

test('the over-budget shortcut still produces a blocked event at the maximum cap', () => {
  const job = startDemo({ ...setup, budget: parseAmount('1000000') });
  const denied = demoPayment(job, purchase(remaining(job) + 1));
  assert.equal(denied.events[0].kind, 'blocked');
  assert.equal(denied.spent, 0);
});

test('revocation immediately ends spending and preserves the unused budget', () => {
  const job = { ...demoPayment(startDemo(setup), purchase(3)), revoked: true };
  assert.equal(status(job, now), 'Revoked');
  assert.equal(timeLeft(job, now), 'Revoked');
  assert.equal(status(job, job.expiresAt + 1), 'Revoked');
  assert.throws(() => demoPayment(job, purchase(1)), /access has ended/i);
  assert.equal(remaining(job), 2);
});

test('demo access expires at the exact deadline', () => {
  const job = startDemo(setup, now - 3_600_000);
  assert.equal(status(job, now - 1), 'Active');
  assert.equal(status(job, now), 'Expired');
  assert.throws(() => demoPayment(job, purchase(1)), /access has ended/i);
});

test('live status follows the inclusive ledger boundary even when the wall clock drifts', () => {
  const active = liveJob({ ...rule, ledger: rule.validUntil });
  assert.equal(isExpired(active, active.expiresAt + 60_000), false);
  assert.equal(timeLeft(active, active.expiresAt + 60_000), 'Check ledger');
  const closed = liveJob({ ...rule, ledger: rule.validUntil + 1, expired: true }, active);
  assert.equal(status(closed, now - 60_000), 'Expired');
});

test('partial receipts reconcile in stroops and a repeated transaction counts once', () => {
  const job = liveJob({ ...rule, spent: 0.3 });
  const receipt = {
    kind: 'payment',
    title: 'Materials',
    time: now,
    detail: '',
    amount: 0.1,
    hash: 'a',
  };
  const first = record(job, receipt);
  assert.equal(partialReceipts(first), true);
  const complete = record(first, { ...receipt, amount: 0.2, hash: 'b' });
  const repeated = record(complete, receipt);
  assert.equal(repeated.events.length, 2);
  assert.equal(partialReceipts(repeated), false);
  assert.equal(partialReceipts({ ...repeated, spent: 0.2999999 }), true);
});

test('live refresh updates policy totals and keeps receipts only for the same job and worker', () => {
  const recent = record(liveJob(rule, null, 'Tunde'), {
    kind: 'grant',
    time: now,
    title: 'Worker access granted',
    detail: 'Tunde',
  });
  const updated = liveJob({ ...rule, spent: 3 }, recent);
  assert.equal(updated.workerName, 'Tunde');
  assert.deepEqual(updated.events, recent.events);
  assert.equal(remaining(updated), 2);
  assert.equal(partialReceipts(updated), true);
  assert.deepEqual(liveJob({ ...rule, supplier: 'other' }, updated).events, []);
  assert.deepEqual(liveJob({ ...rule, id: 8 }, updated).events, []);
  assert.deepEqual(liveJob({ ...rule, worker: 'worker-b' }, updated).events, []);
});

test('a payment confirmed during revocation updates the report without double counting', () => {
  const closed = { ...liveJob({ ...rule, spent: 2 }), revoked: true };
  const receipt = {
    kind: 'payment',
    amount: 3,
    time: now,
    title: 'Fittings',
    detail: '',
    hash: 'tx',
  };
  assert.equal(withSettledPayments(closed).spent, 2);
  const observed = withSettledPayments(record(closed, receipt));
  assert.equal(observed.spent, 3);
  assert.equal(remaining(observed), 2);
  assert.equal(withSettledPayments(record(observed, receipt)).spent, 3);
  assert.equal(status(observed, now), 'Revoked');
});
