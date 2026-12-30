import { useEffect, useRef, useState } from 'react';
import {
  demoPayment,
  isExpired,
  liveJob,
  merchants,
  partialReceipts,
  record,
  remaining,
  seedDemo,
  short,
  startDemo,
  status,
  withSettledPayments,
  type Entry,
  type Job,
  type Mode,
  type Payment,
  type Setup,
} from './job';
import type { StellarSession, LiveRule } from './stellar';

export type Panel =
  | 'guide'
  | 'account'
  | 'setup'
  | 'pay'
  | 'challenge'
  | 'other'
  | 'revoke'
  | 'receipt'
  | 'report'
  | 'reset'
  | 'rules'
  | 'network'
  | 'proof'
  | null;
export type Notice = { message: string; hash?: string };
const invitation = location.hash.match(/^#worker(?:=([A-Z2-7]{56}))?$/);
const initialMode: Mode = invitation ? 'worker' : location.hash === '#testnet' ? 'owner' : 'demo';

async function fillReceipts(job: Job, owner: string) {
  const rule = job.rule!;
  if (!job.revoked && !partialReceipts(job)) return job;
  const { readPayments } = await import('./evidence');
  const ledger = job.revoked
    ? (await (await import('./stellar')).server.getLatestLedger()).sequence
    : rule.ledger;
  const payments = await readPayments(owner, rule.id, ledger, rule.validUntil);
  const known = new Set(job.events.map((event) => event.hash));
  const additions: Entry[] = payments
    .filter((p) => !known.has(p.hash))
    .map((p) => ({
      ...p,
      kind: 'payment',
      title: short(p.recipient),
      detail: 'Stellar transfer',
    }));
  return withSettledPayments({
    ...job,
    events: [...job.events, ...additions].sort((a, b) => b.time - a.time),
  });
}

function endAccess(old: Job) {
  return old.revoked
    ? old
    : record(
        { ...old, revoked: true },
        {
          kind: 'revoke',
          title: 'Access ended',
          detail: 'Rule removed from Stellar',
          time: Date.now(),
        },
      );
}

export function useWorkspace() {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [demo, setDemo] = useState(seedDemo);
  const [current, setCurrent] = useState<Job | null>(null);
  const [owner, setOwner] = useState('');
  const [balance, setBalance] = useState<number | null>(null);
  const [worker, setWorker] = useState('');
  const [recipient, setRecipient] = useState('');
  const [supplier, setSupplier] = useState('');
  const [invite, setInvite] = useState(invitation?.[1] ?? '');
  const [history, setHistory] = useState<{ job: Job; owner: string }[]>([]);
  const [panel, setPanel] = useState<Panel>(location.hash === '#proof' ? 'proof' : null);
  const [page, setPage] = useState<'overview' | 'activity'>('overview');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<Notice | null>(null);
  const [warning, setWarning] = useState('');
  const [receipt, setReceipt] = useState<Entry | null>(null);
  const [now, setNow] = useState(Date.now);
  const [creationHash, setCreationHash] = useState('');
  const [fundHash, setFundHash] = useState('');
  const [connectedAs, setConnectedAs] = useState<'owner' | 'worker' | null>(null);
  const session = useRef<StellarSession | null>(null);
  const locked = useRef(false);
  const job = mode === 'demo' ? demo : current;
  const active = job && status(job, now) === 'Active';
  const alternateRecipient =
    mode === 'demo'
      ? merchants.find((merchant) => merchant !== demo.supplier)!
      : (session.current?.alternateRecipient ?? '');

  async function live() {
    if (!session.current) session.current = new (await import('./stellar')).StellarSession();
    return session.current;
  }

  function open(next: Panel) {
    if (locked.current) return;
    if (location.hash === '#proof' && next !== 'proof')
      window.history.replaceState(null, '', location.pathname + location.search);
    setError(null);
    if (next === 'setup') setSupplier('');
    setPanel(next);
  }
  function showReceipt(item: Entry) {
    setError(null);
    setReceipt(item);
    setPanel('receipt');
  }
  function navigate(view: 'overview' | 'activity') {
    if (locked.current) return;
    setPage(view);
    open(null);
    window.scrollTo(0, 0);
  }
  async function run(label: string, fn: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(label);
    setError(null);
    try {
      await fn();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to complete this action. Please try again.';
      const hash =
        err instanceof Error && 'hash' in err && typeof err.hash === 'string'
          ? err.hash
          : undefined;
      setError({ message, hash });
    } finally {
      locked.current = false;
      setBusy('');
      setNow(Date.now());
    }
  }

  function archive(old: Job | null) {
    if (old) setHistory((list) => [{ job: old, owner: old.rule ? owner : '' }, ...list]);
  }

  async function updateJob(address: string, rule: LiveRule | null, old: Job | null) {
    if (rule && old?.rule && rule.id < old.rule.id) rule = null;
    if (!rule && !old) return;
    if (rule && old && old.rule?.id !== rule.id) archive(old);
    let next = rule ? liveJob(rule, old) : endAccess(old!);
    setCurrent(next);
    try {
      next = await fillReceipts(next, address);
      setCurrent(next);
    } catch {
      setWarning('Budget synced. Some transaction receipts are unavailable. Refresh to try again.');
    }
  }

  async function sync(address = owner, old = current, role = connectedAs) {
    const api = await live();
    setWarning('');
    const [ruleResult, balanceResult] = await Promise.allSettled([
      api.refresh(),
      role === 'owner' ? api.balance() : Promise.resolve(null),
    ]);
    setBalance(balanceResult.status === 'fulfilled' ? balanceResult.value : null);
    if (ruleResult.status === 'rejected') {
      setWarning('Could not sync the job. Displayed amounts may be out of date.');
      throw ruleResult.reason;
    }
    await updateJob(address, ruleResult.value, old);
  }

  function switchMode(target: Mode) {
    if (connectedAs && target !== 'demo') target = connectedAs;
    setMode(target);
    setPage('overview');
    setPanel(null);
    setError(null);
    window.history.replaceState(
      null,
      '',
      location.pathname +
        location.search +
        (target === 'demo' ? '' : target === 'owner' ? '#testnet' : '#worker'),
    );
    if (target === 'demo') return;
    void run('Opening Testnet…', async () => {
      const api = await live();
      if (connectedAs && owner) await sync();
      else if (target === 'owner') {
        const address = await api.restore();
        if (address) {
          setConnectedAs('owner');
          setOwner(address);
          await sync(address, null, 'owner');
        }
      } else {
        setWorker(await api.createWorker());
      }
    });
  }
  useEffect(() => {
    if (initialMode !== 'demo') switchMode(initialMode);
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (
      mode === 'demo' ||
      !owner ||
      current?.revoked ||
      panel ||
      busy ||
      error ||
      !current?.rule ||
      current.rule.expired
    )
      return;
    const refresh = async () => {
      if (locked.current || document.hidden) return;
      // Never let a background read overwrite a later authorization.
      const previous = current;
      try {
        let rule = await session.current!.refresh();
        if (rule && previous.rule && rule.id < previous.rule.id) rule = null;
        if (cancelled || locked.current) return;
        let next = rule ? liveJob(rule, previous) : endAccess(previous);
        try {
          next = await fillReceipts(next, owner);
        } catch {
          if (!cancelled) setWarning('Some receipts are unavailable. Refresh to try again.');
        }
        if (!cancelled && !locked.current) {
          if (rule && rule.id !== previous.rule?.id) archive(previous);
          if (next.spent !== previous.spent) setBalance(null);
          setCurrent(next);
        }
      } catch {
        if (!cancelled) setWarning('Sync interrupted. Refresh to check the latest budget.');
      }
    };
    let cancelled = false;
    const timer = window.setInterval(refresh, 20000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [mode, owner, current, panel, busy, error]);

  useEffect(() => {
    if (!job || job.revoked || !isExpired(job, now) || job.events.some((e) => e.kind === 'expired'))
      return;
    const ended = record(job, {
      kind: 'expired',
      title: 'Worker access expired',
      detail: job.workerName,
      time: job.rule ? now : job.expiresAt,
    });
    if (mode === 'demo') setDemo(ended);
    else setCurrent(ended);
  }, [job, mode, now]);

  function login(create: boolean) {
    void run(
      create ? 'Creating and funding your account…' : 'Looking up your passkey…',
      async () => {
        const api = await live();
        const result = create
          ? await api.createOwner()
          : {
              address: await api.connectOwner(),
              hash: '',
              fundingError: undefined,
              fundingHash: undefined,
            };
        setFundHash(result.fundingHash || '');
        setOwner(result.address);
        setCreationHash(result.hash);
        setConnectedAs('owner');
        setPanel(null);
        await sync(result.address, null, 'owner');
        if (result.fundingError) setWarning(result.fundingError);
      },
    );
  }
  function fund() {
    void run('Funding with Friendbot…', async () => {
      const result = await (await live()).fund();
      setFundHash(result.hash);
      await sync();
    });
  }
  function disconnect() {
    void run('Disconnecting…', async () => {
      await session.current?.disconnect();
      session.current = null;
      setWorker('');
      setOwner('');
      setCurrent(null);
      setHistory((list) => list.filter((item) => !item.job.rule));
      setBalance(null);
      setRecipient('');
      setSupplier('');
      setConnectedAs(null);
      setPanel(null);
      setPage('overview');
      setWarning('');
      setCreationHash('');
      setFundHash('');
      setMode('owner');
      setInvite('');
      window.history.replaceState(null, '', '#testnet');
    });
  }
  function join() {
    void run('Finding your spending rule…', async () => {
      const address = invite.trim();
      const api = await live();
      const rule = await api.join(address);
      setOwner(address);
      setConnectedAs('worker');
      setPanel(null);
      setWarning('');
      await updateJob(address, rule, null);
    });
  }
  function start(setup: Setup) {
    void run('Authorizing job…', async () => {
      if (!setup.name || new TextEncoder().encode(setup.name).length > 20)
        throw new Error('Use a job name between 1 and 20 bytes.');
      if (!setup.workerName) throw new Error('Enter the worker’s name.');
      if (!setup.supplier?.trim()) throw new Error('Choose an approved supplier.');
      if (mode === 'demo') {
        archive(demo);
        setDemo(startDemo(setup));
      } else {
        if (active) throw new Error('Revoke the current worker before creating another job.');
        const api = await live();
        const key = setup.worker || (await api.createWorker());
        const { rule, hash } = await api.activate({ ...setup, worker: key });
        archive(current);
        const next = liveJob(rule, null, setup.workerName);
        setCurrent(
          record(next, {
            kind: 'grant',
            time: Date.now(),
            title: 'Worker access granted',
            detail: setup.workerName,
            hash,
          }),
        );
        setWarning('');
      }
      setPanel(null);
      setPage('overview');
    });
  }

  function createSupplier() {
    void run('Preparing a Testnet supplier…', async () =>
      setSupplier(await (await live()).createRecipient()),
    );
  }
  function createRecipient() {
    void run('Preparing a Testnet recipient…', async () =>
      setRecipient(await (await live()).createRecipient()),
    );
  }

  function pay(payment: Payment, challenge: boolean) {
    const label = panel === 'other' ? 'Checking supplier…' : 'Checking spending limit…';
    void run(challenge ? label : 'Signing payment…', async () => {
      if (!job || !active) throw new Error('Worker access is no longer active.');
      if (!payment.recipient) throw new Error('Enter a payment recipient.');
      if (mode === 'demo') {
        const next = demoPayment(job, payment);
        if (challenge && next.events[0].kind !== 'blocked')
          throw new Error('This payment would be allowed. No simulated budget was spent.');
        setDemo(next);
        showReceipt(next.events[0]);
        return;
      }
      const api = await live();
      const { PolicyDenial } = await import('./stellar');
      const event: Entry = {
        kind: 'payment',
        title: short(payment.recipient),
        time: Date.now(),
        detail: payment.note,
        amount: payment.amount,
        recipient: payment.recipient,
      };
      let next = job;
      try {
        const result = await api.transfer(
          job.rule!.id,
          payment.recipient,
          payment.amount,
          challenge,
        );
        event.hash = result.hash;
        event.time = result.settledAt;
        if (result.rule) next = liveJob(result.rule, job);
        else if (result.refreshError) setWarning(result.refreshError);
        else next = endAccess(job);
        setBalance(null);
      } catch (err) {
        if (!(err instanceof PolicyDenial)) throw err;
        event.kind = 'blocked';
        event.blockReason = err.code === 4101 ? 'supplier' : 'budget';
        event.denial = {
          code: err.code,
          ledger: err.ledger,
          diagnosticXdr: err.diagnostic,
          invocationXdr: err.invocationXdr,
        };
        try {
          const rule = await api.refresh();
          if (rule && rule.id === job.rule?.id) next = liveJob(rule, job);
        } catch {
          setWarning('The policy blocked this payment. Refresh for the latest balance.');
        }
      }
      setCurrent(withSettledPayments(record(next, event)));
      showReceipt(event);
    });
  }

  function revoke() {
    void run('Revoking access…', async () => {
      if (!job) return;
      let latest = job;
      let hash: string | undefined;
      if (mode === 'owner') {
        const api = await live();
        const rule = await api.refresh();
        if (!rule || rule.id !== job.rule?.id)
          throw new Error('The job changed. Refresh before revoking access.');
        latest = liveJob(rule, job);
        hash = (await api.revoke(rule.id)).hash;
      }
      const entry: Entry = {
        kind: 'revoke',
        time: Date.now(),
        title: 'Worker access revoked',
        detail: job.workerName,
        hash,
      };
      const closed = record({ ...latest, revoked: true }, entry);
      if (mode === 'demo') setDemo(closed);
      else {
        setCurrent(closed);
        try {
          setCurrent(await fillReceipts(closed, owner));
        } catch {
          setWarning('Access revoked. Refresh to retrieve final receipts.');
        }
      }
      showReceipt(entry);
    });
  }
  function reset() {
    setDemo(seedDemo());
    setHistory((list) => list.filter((item) => item.job.rule));
    setPanel(null);
    setPage('overview');
  }

  return {
    job,
    mode,
    active,
    owner,
    balance,
    worker,
    recipient,
    setRecipient,
    alternateRecipient,
    supplier,
    setSupplier,
    createSupplier,
    invite,
    setInvite,
    panel,
    open,
    page,
    navigate,
    now,
    busy,
    error,
    setError,
    warning,
    receipt,
    showReceipt,
    creationHash,
    fundHash,
    connectedAs,
    switchMode,
    login,
    join,
    start,
    revoke,
    reset,
    createRecipient,
    pay,
    disconnect,
    fund,
    history: history.filter((item) => (mode === 'demo' ? !item.job.rule : item.owner === owner)),
    refresh: () => run('Syncing with Stellar…', () => sync()),
    remaining: job ? remaining(job) : 0,
  };
}

export type Workspace = ReturnType<typeof useWorkspace>;
