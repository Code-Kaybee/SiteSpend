import type { LiveRule } from './stellar';

export type Kind = 'payment' | 'blocked' | 'grant' | 'revoke' | 'expired';
export interface Entry {
  kind: Kind;
  time: number;
  title: string;
  detail: string;
  amount?: number;
  recipient?: string;
  hash?: string;
  denial?: { code: 3221; ledger: number; diagnosticXdr: string };
}
export type Mode = 'demo' | 'owner' | 'worker';
export interface Job {
  name: string;
  budget: number;
  spent: number;
  workerName: string;
  events: Entry[];
  rule?: LiveRule;
  expiresAt: number;
  revoked: boolean;
}
export interface Setup {
  name: string;
  budget: number;
  durationMinutes: number;
  worker: string;
  workerName: string;
}
export type Payment = { amount: number; recipient: string; note: string };

export const merchants = [
  'Yaba Plumbing Supply',
  'Eko Building Supplies',
  'Mainland Hardware',
  'Metro Haulage',
];
export const explorer = (hash: string) =>
  'https://stellar.expert/explorer/testnet/tx/' + encodeURIComponent(hash);
export const short = (s: string) => s.slice(0, 6) + '…' + s.slice(-5);
const formatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 7,
});
export const format = (x: number) => formatter.format(x);
export const units = (x: number) => Math.round(x * 1e7);
export const remaining = (job: Job) => Math.max(0, units(job.budget) - units(job.spent)) / 1e7;
export const paidUnits = (job: Job) =>
  job.events.reduce((sum, event) => sum + (event.kind === 'payment' ? units(event.amount!) : 0), 0);
export const partialReceipts = (job: Job) => units(job.spent) !== paidUnits(job);
export const isExpired = (job: Job, now: number) => job.rule?.expired ?? now >= job.expiresAt;
export const status = (job: Job, now: number) =>
  job.revoked ? 'Revoked' : isExpired(job, now) ? 'Expired' : 'Active';

export function parseAmount(text: string) {
  const amount = Number(text.trim());
  if (
    !/^(?:\d+\.?\d{0,7}|\.\d{1,7})$/.test(text.trim()) ||
    !Number.isSafeInteger(units(amount)) ||
    amount <= 0 ||
    amount > 1_000_000
  ) {
    throw new Error('Enter a positive amount up to 1,000,000 XLM with at most 7 decimal places.');
  }
  return amount;
}

export function timeLeft(job: Job, now: number) {
  if (status(job, now) !== 'Active') return status(job, now);
  const m = Math.ceil((job.expiresAt - now) / 60000);
  if (m < 1) return job.rule ? 'Check ledger' : '<1 min';
  return (
    (job.rule ? '≈ ' : '') +
    (m >= 60 ? Math.floor(m / 60) + 'h ' : '') +
    (m % 60 || m < 60 ? (m % 60) + 'm' : '')
  );
}

export function startDemo(setup: Setup, time = Date.now()): Job {
  return {
    ...setup,
    spent: 0,
    revoked: false,
    expiresAt: time + setup.durationMinutes * 60_000,
    events: [{ kind: 'grant', time, title: 'Worker access granted', detail: setup.workerName }],
  };
}
export function seedDemo(): Job {
  const now = Date.now();
  const job = startDemo(
    {
      name: 'Yaba Heights',
      budget: 500,
      durationMinutes: 240,
      workerName: 'Tunde Adeyemi',
      worker: '',
    },
    now - 78 * 60_000,
  );
  job.spent = 125;
  job.events.unshift(
    {
      kind: 'payment',
      title: merchants[1],
      detail: 'Cement bags',
      amount: 80,
      time: now - 8 * 60_000,
      recipient: merchants[1],
    },
    {
      kind: 'payment',
      title: merchants[2],
      detail: 'Safety equipment',
      amount: 45,
      time: now - 39 * 60_000,
      recipient: merchants[2],
    },
  );
  return job;
}

export function liveJob(rule: LiveRule, previous?: Job | null, workerName?: string): Job {
  const same = previous?.rule?.id === rule.id && previous.rule.worker === rule.worker;
  return {
    rule,
    name: rule.name,
    spent: rule.spent,
    budget: rule.budget,
    workerName: workerName || (same ? previous.workerName : 'Field worker'),
    expiresAt: Date.now() + Math.max(0, rule.validUntil - rule.ledger + 1) * 5000,
    revoked: false,
    events: same ? previous.events : [],
  };
}

export function record(job: Job, event: Entry): Job {
  return {
    ...job,
    events: [event, ...job.events.filter((e) => !event.hash || e.hash !== event.hash)],
  };
}

// After a rule is removed its policy state is gone. A late receipt can
// increase the last observed total, but missing receipts cannot reduce it.
export function withSettledPayments(job: Job): Job {
  return { ...job, spent: Math.max(units(job.spent), paidUnits(job)) / 1e7 };
}
export function demoPayment(job: Job, payment: Payment) {
  if (
    !(payment.amount > 0) ||
    payment.amount > 1_000_001 ||
    units(payment.amount) / 1e7 !== payment.amount
  )
    throw new Error('Invalid payment amount.');
  if (status(job, Date.now()) !== 'Active')
    throw new Error('Access has ended. Start a new job to make payments.');
  const approved = units(payment.amount) <= units(remaining(job));
  const event: Entry = {
    kind: approved ? 'payment' : 'blocked',
    time: Date.now(),
    title: payment.recipient,
    detail: payment.note,
    recipient: payment.recipient,
    amount: payment.amount,
  };
  const spent = approved ? (units(job.spent) + units(payment.amount)) / 1e7 : job.spent;
  return record({ ...job, spent }, event);
}

export function downloadReport(job: Job, owner: string, now: number) {
  const rule = job.rule;
  const data = {
    network: rule ? 'Stellar Testnet' : 'Simulation • no funds transferred',
    generatedAt: new Date(now).toISOString(),
    job: job.name,
    worker: job.workerName,
    status: status(job, now),
    capXLM: job.budget,
    spentXLM: job.spent,
    unusedXLM: remaining(job),
    partialReceipts: partialReceipts(job),
    scope: 'Direct XLM transfers to any recipient',
    ...(rule
      ? {
          ownerAccount: owner,
          workerPublicKey: rule.worker,
          ruleId: rule.id,
          lastObservedLedger: rule.ledger,
          validThroughLedger: rule.validUntil,
          note: 'Latest observed spending, including confirmed payments. Activity includes available receipts and local attempts. Notes and names are local labels.',
        }
      : { expiresAt: new Date(job.expiresAt).toISOString() }),
    events: job.events.map(({ time, hash, ...rest }) => ({
      ...rest,
      time: new Date(time).toISOString(),
      hash,
      explorer: hash ? explorer(hash) : undefined,
    })),
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'sitespend-' + (rule ? 'testnet-' + rule.id : 'demo') + '-' + now + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
