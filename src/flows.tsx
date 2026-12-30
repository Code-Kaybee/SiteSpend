import { useState, type FormEvent } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  FlaskConical,
  Fingerprint,
  KeyRound,
  Monitor,
  MoveRight,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldBan,
  ShieldCheck,
  Smartphone,
  Store,
  Wallet,
} from 'lucide-react';
import { Address, Guide, Modal, Receipt, Report, SupplierRow, Tx } from './components';
import { format, parseAmount, remaining, units, merchants, type Job } from './job';
import type { Workspace } from './use-workspace';
import { Proof } from './proof';

function Invite({ owner }: { owner: string }) {
  const url = location.origin + location.pathname + '#worker=' + owner;
  const host = location.hostname;
  const local =
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    /^127(?:\.\d+){3}$/.test(host) ||
    host === '[::1]' ||
    host === '0.0.0.0';
  if (local)
    return (
      <div className="invite">
        <div>
          <a className="text-link" href={url} target="_blank" rel="noopener noreferrer">
            Open worker tab <ArrowUpRight size={16} />
          </a>
          <p>
            Keep that tab open. Paste its public key below, approve the job, then choose Find job in
            the worker tab.
          </p>
          <p>For a separate phone, open Ààlà at an HTTPS address both devices can reach.</p>
          <Address value={url} full />
        </div>
      </div>
    );
  return (
    <div className="invite">
      <QRCodeSVG
        value={url}
        size={108}
        marginSize={2}
        title="Open worker setup on another device"
      />
      <div>
        <strong>Scan on the worker’s phone</strong>
        <p>
          Keep the worker page open. Copy its public key here, approve the job, then tap Find job on
          the phone.
        </p>
        <Address value={url} />
      </div>
    </div>
  );
}

function Setup({ w }: { w: Workspace }) {
  const demo = w.mode === 'demo';
  const [remote, setRemote] = useState(false);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const value = (s: string) => String(data.get(s) ?? '').trim();
    try {
      if (remote && !value('key')) throw new Error('Paste the public key from the worker’s page.');
      w.start({
        name: value('name'),
        workerName: value('worker'),
        budget: parseAmount(value('cap')),
        durationMinutes: Number(value('duration')),
        worker: value('key'),
        supplier: value('supplier'),
      });
    } catch (err) {
      w.setError({ message: (err as Error).message });
    }
  }
  if (!demo && w.active)
    return (
      <Modal w={w} title="One job at a time">
        <p>Revoke the current worker’s access or wait for it to expire before opening a new job.</p>
        <button className="btn danger wide" onClick={() => w.open('revoke')}>
          Revoke access
        </button>
      </Modal>
    );
  return (
    <Modal w={w} title={demo ? 'New demo job' : 'Create a Testnet job'}>
      <p>
        {demo
          ? 'Start a simulated job. The previous demo moves to your reports.'
          : 'Use your passkey to approve one supplier, a total budget and an expiry.'}
      </p>
      <form onSubmit={submit}>
        <label>
          Job name
          <input
            name="name"
            maxLength={20}
            required
            defaultValue={demo ? '' : 'Yaba Heights'}
            placeholder="e.g. Yaba Heights"
          />
        </label>
        <label>
          Worker name
          <input
            name="worker"
            maxLength={40}
            required
            placeholder="e.g. Tunde Adeyemi"
            defaultValue={demo ? '' : 'Field worker'}
          />
        </label>
        <div className="pair">
          <label>
            Budget in XLM
            <input name="cap" inputMode="decimal" required defaultValue="5" />
          </label>
          <label>
            Access window
            <select name="duration" defaultValue="60">
              {[1, 5, 15, 30, 60, 120, 240, 480, 1440].map((m) => (
                <option value={m} key={m}>
                  {m >= 60 ? m / 60 + ' hr' : m + ' min'}
                </option>
              ))}
            </select>
          </label>
        </div>
        {demo ? (
          <label>
            Approved supplier
            <select name="supplier" required>
              {merchants.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
        ) : (
          <div className="supplier-field">
            <label>
              Supplier public address
              <textarea
                name="supplier"
                rows={2}
                required
                spellCheck="false"
                autoCapitalize="none"
                placeholder="G…"
                value={w.supplier}
                onChange={(e) => w.setSupplier(e.target.value)}
              />
            </label>
            <button type="button" className="link under" onClick={w.createSupplier}>
              <Plus />
              Create Testnet supplier
            </button>
          </div>
        )}
        {!demo && (
          <>
            <div className="segments">
              <button type="button" aria-pressed={!remote} onClick={() => setRemote(false)}>
                <Monitor />
                This tab
              </button>
              <button type="button" aria-pressed={remote} onClick={() => setRemote(true)}>
                <Smartphone />
                Worker phone
              </button>
            </div>
            {remote ? (
              <>
                <Invite owner={w.owner} />
                <label>
                  Worker public key
                  <input
                    name="key"
                    autoCapitalize="none"
                    spellCheck="false"
                    required
                    placeholder="G…"
                  />
                </label>
              </>
            ) : (
              <p className="note">
                A separate worker key will live in this tab until you reload or disconnect. The
                Testnet window is approximate.
              </p>
            )}
          </>
        )}
        <p className="note">
          {demo
            ? 'Only the selected supplier can receive payments for this job.'
            : 'Check the supplier address before approving. The worker can only pay this address.'}
        </p>
        <button className="btn primary wide">
          {demo ? 'Create demo job' : 'Authorize with passkey'} <ArrowRight />
        </button>
      </form>
    </Modal>
  );
}

function Pay({ w, job }: { w: Workspace; job: Job }) {
  const demo = w.mode === 'demo';
  const other = w.panel === 'other';
  const challenge = other || w.panel === 'challenge';
  const left = remaining(job);
  const suggested = w.panel === 'challenge' ? (units(left) + 10_000_000) / 1e7 : Math.min(left, 3);
  const [amount, setAmount] = useState(suggested.toFixed(7).replace(/\.?0+$/, '') || '0');
  const [note, setNote] = useState(
    other ? 'Supplier check' : challenge ? 'Extra supplies' : demo ? 'Pipe fittings' : '',
  );
  const recipient = other ? w.alternateRecipient : job.supplier || w.recipient.trim();
  const canCheckSupplier = !!job.supplier && !!recipient && recipient !== job.supplier && left > 0;
  function submit(e: FormEvent) {
    e.preventDefault();
    if (other && !canCheckSupplier) return;
    try {
      const value = challenge ? suggested : parseAmount(amount);
      w.pay(
        {
          recipient,
          amount: value,
          note: note.trim() || 'Materials',
        },
        challenge,
      );
    } catch (err) {
      w.setError({ message: (err as Error).message });
    }
  }
  return (
    <Modal
      w={w}
      title={other ? 'Try other supplier' : challenge ? 'Try over limit' : 'Make payment'}
    >
      <p>
        {demo
          ? 'Demo mode · Simulated payment'
          : challenge
            ? 'Stellar Testnet · Signed simulation only'
            : 'Stellar Testnet · Worker payment'}
      </p>
      <div className="balance-line">
        <span>{job.name}</span>
        <strong>{format(left)} XLM left</strong>
      </div>
      <form onSubmit={submit}>
        {job.supplier ? (
          <div className="supplier-details">
            <div>
              <strong>
                <ShieldCheck />
                Approved supplier
              </strong>
              {demo ? <span>{job.supplier}</span> : <Address value={job.supplier} full />}
            </div>
            {other && (
              <div>
                <strong>
                  <Store />
                  Other supplier
                </strong>
                {demo ? <span>{recipient}</span> : <Address value={recipient} full />}
              </div>
            )}
          </div>
        ) : (
          <div className="supplier-field">
            <p className="notice warning">This older job allows payments to any recipient.</p>
            <label>
              Recipient public address
              <input
                required
                spellCheck="false"
                autoCapitalize="none"
                placeholder="G…"
                value={w.recipient}
                onChange={(e) => w.setRecipient(e.target.value)}
              />
            </label>
            <button type="button" className="link under" onClick={w.createRecipient}>
              <Plus />
              Create Testnet recipient
            </button>
          </div>
        )}
        <label>
          Amount in XLM
          <input
            required
            inputMode="decimal"
            value={amount}
            readOnly={challenge}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        {challenge ? (
          <div className="notice">
            <ShieldBan />
            <div>
              {other
                ? 'The amount fits the budget. Test whether the worker can pay a different supplier.'
                : 'This purchase is 1 XLM above the remaining budget.'}{' '}
              No payment will be submitted.
            </div>
          </div>
        ) : (
          <label>
            Purchase note
            <input
              placeholder="What is this for?"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={70}
            />
          </label>
        )}
        {!challenge && (
          <p className="note">
            {demo
              ? 'No money will move.'
              : 'Only send to a Testnet account you recognize. Notes stay in this tab.'}
          </p>
        )}
        <button className="btn primary wide" disabled={other && !canCheckSupplier}>
          {other
            ? 'Check supplier'
            : challenge
              ? 'Check spending limit'
              : demo
                ? 'Simulate payment'
                : 'Send Testnet XLM'}{' '}
          <ArrowUpRight />
        </button>
      </form>
    </Modal>
  );
}

function Network({ w }: { w: Workspace }) {
  return (
    <Modal w={w} title="Choose a workspace">
      <button className="option" onClick={() => w.switchMode('demo')}>
        <FlaskConical />
        <span>
          <strong>Demo mode</strong>
          <small>Try a simulated job without a wallet.</small>
        </span>
        {w.mode === 'demo' ? <Check /> : <ChevronRight />}
      </button>
      <button className="option" onClick={() => w.switchMode('owner')}>
        <Wallet />
        <span>
          <strong>Stellar Testnet</strong>
          <small>
            {w.connectedAs === 'worker'
              ? 'Return to your worker session.'
              : 'Use a passkey and test XLM.'}
          </small>
        </span>
        {w.mode !== 'demo' ? <Check /> : <ChevronRight />}
      </button>
      {w.mode === 'demo' && (
        <button className="link under" onClick={() => w.open('reset')}>
          <RotateCcw />
          Reset demo
        </button>
      )}
    </Modal>
  );
}

export function Panel({ w }: { w: Workspace }) {
  const { job, panel, mode } = w;
  if (panel === 'proof') return <Proof w={w} />;
  if (panel === 'network') return <Network w={w} />;
  if (panel === 'guide') return <Guide w={w} />;
  if (panel === 'setup') return <Setup w={w} />;
  if (panel === 'reset')
    return (
      <Modal w={w} title="Reset demo?">
        <p>
          Restore Yaba Heights with 5 XLM available. This clears this tab’s simulated activity.
          Testnet jobs stay separate.
        </p>
        <div className="actions">
          <button className="btn" onClick={() => w.open(null)}>
            Cancel
          </button>
          <button className="btn primary" onClick={w.reset}>
            Reset demo
          </button>
        </div>
      </Modal>
    );
  if (panel === 'account')
    return (
      <Modal w={w} title={mode === 'worker' ? 'Worker session' : 'Owner account'}>
        {mode === 'demo' ? (
          <>
            <p>
              This simulated workspace lets you act as both the owner and the worker. It uses sample
              data and never connects to Stellar.
            </p>
            <button className="btn primary wide" onClick={() => w.switchMode('owner')}>
              Open Stellar Testnet <ArrowUpRight />
            </button>
            <button className="btn wide" onClick={() => w.open('reset')}>
              <RotateCcw />
              Reset demo
            </button>
          </>
        ) : (
          <>
            <p>Stellar Testnet · {mode === 'owner' ? 'Owner smart account' : 'Job account'}</p>
            {w.owner && <Address value={w.owner} full />}
            {mode === 'owner' && w.owner && (
              <>
                <dl>
                  <div>
                    <dt>Account balance</dt>
                    <dd>{w.balance === null ? 'Refresh to load' : format(w.balance) + ' XLM'}</dd>
                  </div>
                  {w.creationHash && (
                    <div>
                      <dt>Deployment</dt>
                      <dd>
                        <Tx hash={w.creationHash} />
                      </dd>
                    </div>
                  )}
                  {w.fundHash && (
                    <div>
                      <dt>Last funding</dt>
                      <dd>
                        <Tx hash={w.fundHash} />
                      </dd>
                    </div>
                  )}
                </dl>
                <div className="actions">
                  <button className="btn" onClick={w.refresh}>
                    <RefreshCw />
                    Refresh
                  </button>
                  <button className="btn" onClick={w.fund}>
                    Fund account
                  </button>
                </div>
              </>
            )}
            {w.owner ? (
              <>
                <p className="note">
                  Disconnecting clears this tab’s worker key and receipts. Any active rule remains
                  until revoked or expired.
                </p>
                <button className="btn wide" onClick={w.disconnect}>
                  Disconnect
                </button>
              </>
            ) : (
              <button className="btn wide" onClick={() => w.switchMode('demo')}>
                Return to demo
              </button>
            )}
          </>
        )}
      </Modal>
    );
  if (!job) return null;
  if (panel === 'rules')
    return (
      <Modal w={w} title="Spending rules">
        <p>
          {job.rule ? 'Stellar Testnet · Soroban smart account' : 'Demo mode · Simulated rules'}
        </p>
        <dl>
          <div>
            <dt>Total limit</dt>
            <dd>{format(job.budget)} XLM</dd>
          </div>
          <div>
            <dt>Permission</dt>
            <dd>Direct XLM transfers</dd>
          </div>
          <SupplierRow job={job} />
          {job.rule ? (
            <>
              {job.rule.supplierPolicy && (
                <div>
                  <dt>Supplier policy</dt>
                  <dd>
                    <Address value={job.rule.supplierPolicy} />
                  </dd>
                </div>
              )}
              <div>
                <dt>Job rule</dt>
                <dd>#{job.rule.id}</dd>
              </div>
              <div>
                <dt>Last ledger read</dt>
                <dd>{job.rule.ledger}</dd>
              </div>
              <div>
                <dt>Valid through ledger</dt>
                <dd>{job.rule.validUntil}</dd>
              </div>
            </>
          ) : (
            <div>
              <dt>Scheduled expiry</dt>
              <dd>{new Date(job.expiresAt).toLocaleTimeString()}</dd>
            </div>
          )}
        </dl>
        <p>
          {job.supplier
            ? 'Only the approved supplier can be paid.'
            : 'This older job allows payments to any recipient.'}{' '}
          All purchases count toward one limit.{' '}
          {job.rule
            ? 'Time remaining is an estimate. The ledger number determines expiry.'
            : 'The owner can end access early.'}
        </p>
        <button className="btn wide" onClick={() => w.open('report')}>
          View job report <ArrowRight />
        </button>
      </Modal>
    );
  if (panel === 'revoke')
    return (
      <Modal w={w} title="Revoke worker access?">
        <p>
          {job.workerName} will lose spending access to {job.name}. The unused{' '}
          {format(remaining(job))} XLM stays with the owner.
        </p>
        <p className="note">
          {job.rule
            ? 'Confirm with your owner passkey on Testnet.'
            : 'This action applies to the simulated job.'}
        </p>
        <div className="actions">
          <button className="btn" onClick={() => w.open(null)}>
            Cancel
          </button>
          <button className="btn filled-danger" onClick={w.revoke}>
            Revoke access
          </button>
        </div>
      </Modal>
    );
  if (panel === 'pay' || panel === 'challenge' || panel === 'other') return <Pay w={w} job={job} />;
  if (panel === 'receipt' && w.receipt) return <Receipt event={w.receipt} w={w} job={job} />;
  if (panel === 'report') return <Report job={job} w={w} />;
  return null;
}

export function Onboarding({ w }: { w: Workspace }) {
  if (w.mode === 'worker')
    return (
      <div className="panel onboarding">
        <div className="symbol">
          <KeyRound />
        </div>
        <h2>Join a job</h2>
        <p>
          Share your public key with the owner. Keep this tab open so you can sign purchases.
          Reloading loses the worker key.
        </p>
        {w.worker ? (
          <Address value={w.worker} full />
        ) : (
          <button className="btn" onClick={() => w.switchMode('worker')}>
            Create worker key
          </button>
        )}
        <label>
          Owner’s smart account
          <input
            value={w.invite}
            autoCapitalize="none"
            spellCheck="false"
            placeholder="C…"
            onChange={(e) => w.setInvite(e.target.value)}
          />
        </label>
        <button disabled={!w.worker || !w.invite} className="btn primary wide" onClick={w.join}>
          Find job <ArrowRight />
        </button>
        <button className="link under" onClick={w.disconnect}>
          Back to owner setup
        </button>
      </div>
    );
  return (
    <section className="panel onboarding">
      <div className="symbol">{w.owner ? <ShieldCheck /> : <Fingerprint />}</div>
      <h2>{w.owner ? 'Ready for a supply run' : 'Set up your job account'}</h2>
      <p>
        {w.owner
          ? 'Choose a worker, approve a supplier and set a temporary XLM spending limit.'
          : 'Create a smart account with your passkey. Give a worker a capped budget without sharing your wallet key.'}
      </p>
      {w.owner ? (
        <>
          <Address value={w.owner} full />
          <p>{w.balance === null ? 'Balance unavailable' : format(w.balance) + ' XLM available'}</p>
          <button className="btn primary wide" onClick={() => w.open('setup')}>
            <Plus />
            New job
          </button>
          <div className="actions">
            <button className="btn" onClick={w.refresh}>
              <RefreshCw />
              Refresh
            </button>
            <button className="btn" onClick={w.fund}>
              Fund account
            </button>
          </div>
        </>
      ) : (
        <>
          <button className="btn primary wide" onClick={() => w.login(true)}>
            <Fingerprint />
            Create owner passkey
          </button>
          <button className="btn wide" onClick={() => w.login(false)}>
            Connect existing passkey
          </button>
          <button className="link under" onClick={() => w.switchMode('worker')}>
            Join as a worker <MoveRight />
          </button>
        </>
      )}
      <p className="note">
        Testnet funds only. Use the same browser to reconnect your owner account.
      </p>
    </section>
  );
}
