import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Clock3,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  LoaderCircle,
  Printer,
  Search,
  ShieldBan,
  ShieldCheck,
  ShieldX,
  TriangleAlert,
  X,
} from 'lucide-react';
import {
  downloadReport,
  explorer,
  format,
  remaining,
  short,
  status,
  partialReceipts,
  type Entry,
  type Job,
} from './job';
import type { Workspace } from './use-workspace';

export function Address({ value, full = false }: { value: string; full?: boolean }) {
  const [text, setText] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setText('Copied');
    } catch {
      setText('Select to copy');
    }
    window.setTimeout(() => setText(''), 2000);
  }
  return (
    <span className={'address ' + (full ? 'full' : '')}>
      <code title={value}>{full || text === 'Select to copy' ? value : short(value)}</code>
      <button
        type="button"
        onClick={copy}
        className="icon"
        aria-label="Copy address"
        title="Copy address"
      >
        {text || <Copy size={14} />}
      </button>
    </span>
  );
}

export function Supplier({ job }: { job: Job }) {
  if (!job.supplier) return 'Any recipient';
  return job.rule ? <Address value={job.supplier} /> : job.supplier;
}

export function SupplierRow({ job }: { job: Job }) {
  return (
    <div>
      <dt>{job.supplier ? 'Approved supplier' : 'Recipients'}</dt>
      <dd>
        <Supplier job={job} />
      </dd>
    </div>
  );
}

export function Tx({ hash }: { hash: string }) {
  return (
    <a className="text-link" href={explorer(hash)} target="_blank" rel="noreferrer">
      View transaction <ExternalLink size={14} />
    </a>
  );
}

export function Feedback({ w }: { w: Workspace }) {
  if (w.busy)
    return (
      <div role="status" className="notice">
        <LoaderCircle size={18} className="spin" />
        {w.busy}
      </div>
    );
  if (!w.error) return null;
  return (
    <div role="alert" className="notice error">
      <TriangleAlert size={17} />
      <div>
        {w.error.message}
        {w.error.hash && <Tx hash={w.error.hash} />}
      </div>
      <button
        className="icon"
        aria-label="Dismiss error"
        type="button"
        onClick={() => w.setError(null)}
      >
        <X size={16} />
      </button>
    </div>
  );
}

export function Modal({
  w,
  title,
  children,
}: {
  w: Workspace;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        w.open(null);
      }}
      onClick={(e) => {
        if (e.target === ref.current) w.open(null);
      }}
    >
      <section className="dialog-body">
        <div className="section-title">
          <h2 id="dialog-title">{title}</h2>
          <button
            className="icon"
            disabled={!!w.busy}
            type="button"
            aria-label="Close"
            onClick={() => w.open(null)}
          >
            <X size={20} />
          </button>
        </div>
        <fieldset disabled={!!w.busy}>{children}</fieldset>
        <Feedback w={w} />
      </section>
    </dialog>
  );
}

export const info = {
  grant: { icon: KeyRound, status: 'Granted', color: 'indigo' },
  revoke: { icon: ShieldX, status: 'Revoked', color: 'red' },
  expired: { icon: Clock3, status: 'Expired', color: 'gray' },
  blocked: { icon: ShieldBan, status: 'Blocked', color: 'red' },
  payment: { icon: ArrowUpRight, status: 'Paid', color: 'green' },
};

function stamp(date: number, now: number) {
  const t = new Date(date);
  return (
    (t.toDateString() === new Date(now).toDateString()
      ? 'Today'
      : t.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })) +
    ', ' +
    t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  );
}

function supplierDenied(event: Entry) {
  return event.blockReason === 'supplier' || event.denial?.code === 4101;
}

function blockLabel(event: Entry) {
  if (event.kind !== 'blocked') return '';
  return supplierDenied(event) ? 'Supplier not approved' : 'Over budget';
}

export function Activity({ w, job }: { w: Workspace; job: Job }) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const all = w.page === 'activity';
  const items = all
    ? job.events.filter(
        (e) =>
          (filter === 'all' ||
            e.kind === filter ||
            (filter === 'access' && !['payment', 'blocked'].includes(e.kind))) &&
          [e.title, e.detail, e.recipient, e.hash, blockLabel(e)]
            .join(' ')
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      )
    : job.events.slice(0, 4);
  const partial = partialReceipts(job);
  return (
    <section className="panel activity">
      <div className="section-title">
        <h2>{all ? 'Job activity' : 'Recent activity'}</h2>
        {all ? (
          <button className="link" onClick={() => w.open('report')}>
            <Download />
            Job report
          </button>
        ) : (
          <button className="link" onClick={() => w.navigate('activity')}>
            View all <ChevronRight size={16} />
          </button>
        )}
      </div>
      {all && (
        <div className="filters">
          <label>
            <Search size={17} />
            <input
              aria-label="Search activity"
              type="search"
              placeholder="Search activity"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter by type"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">All activity</option>
            <option value="payment">Payments</option>
            <option value="blocked">Blocked</option>
            <option value="access">Access</option>
          </select>
        </div>
      )}
      {partial && (
        <p className="note">
          Some receipts are missing. Spending totals come from the last policy read.
        </p>
      )}
      {items.length ? (
        <div className="rows">
          <div className="activity-row column-labels" aria-hidden="true">
            <span>Activity</span>
            <span>Time</span>
            <span>Amount</span>
            <span>Status</span>
            <span />
          </div>
          {items.map((e, i) => {
            const type = info[e.kind];
            return (
              <button className="activity-row" key={e.hash || i} onClick={() => w.showReceipt(e)}>
                <span className="entry-name">
                  <span className={'symbol ' + e.kind}>
                    <type.icon size={19} />
                  </span>
                  <span>
                    <strong>{e.title}</strong>
                    <small>{blockLabel(e) || e.detail}</small>
                  </span>
                </span>
                <time dateTime={new Date(e.time).toISOString()}>{stamp(e.time, w.now)}</time>
                <strong className={'amount ' + e.kind}>
                  {e.amount ? (e.kind === 'payment' ? '−' : '') + format(e.amount) + ' XLM' : '—'}
                </strong>
                <span className={'badge ' + type.color}>
                  {e.kind === 'payment' && <Check size={13} />}
                  {type.status}
                </span>
                <ChevronRight className="arrow" size={17} />
              </button>
            );
          })}
        </div>
      ) : (
        <div className="empty">
          {job.events.length
            ? 'No entries match this search.'
            : 'No activity recorded in this tab yet.'}
        </div>
      )}
    </section>
  );
}

export function Receipt({ w, job, event }: { w: Workspace; job: Job; event: Entry }) {
  const blocked = event.kind === 'blocked';
  const live = !!job.rule;
  const type = info[event.kind];
  const Icon = blocked ? ShieldBan : event.kind === 'payment' ? Check : type.icon;
  const reason = supplierDenied(event)
    ? 'The owner approved a different supplier for this job.'
    : 'This payment would exceed the job budget.';
  return (
    <Modal
      w={w}
      title={
        blocked ? blockLabel(event) : event.kind === 'payment' ? 'Payment receipt' : event.title
      }
    >
      <div className={'outcome ' + type.color}>
        <Icon size={25} />
        <strong>{event.amount ? format(event.amount) + ' XLM' : job.name}</strong>
        {type.status}
      </div>
      <p>
        {blocked
          ? event.denial
            ? `${reason} Stellar returned error ${event.denial.code} during signed simulation. No payment was submitted.`
            : `${reason} No funds moved.`
          : event.kind === 'revoke'
            ? 'The worker can no longer spend from this job. Unused funds stay in the owner’s account.'
            : event.kind === 'payment'
              ? live
                ? 'The payment settled on Stellar Testnet.'
                : 'Simulated payment. No funds moved.'
              : event.detail}
      </p>
      <dl>
        <div>
          <dt>Network</dt>
          <dd>{live ? 'Stellar Testnet' : 'Demo mode'}</dd>
        </div>
        <div>
          <dt>Time</dt>
          <dd>{new Date(event.time).toLocaleString()}</dd>
        </div>
        {event.denial && (
          <div>
            <dt>Simulation ledger</dt>
            <dd>{event.denial.ledger}</dd>
          </div>
        )}
        {event.recipient && (
          <div>
            <dt>Recipient</dt>
            <dd>{live ? <Address value={event.recipient} /> : event.recipient}</dd>
          </div>
        )}
        {(supplierDenied(event) || event.kind === 'grant') && <SupplierRow job={job} />}
        {event.recipient && (
          <div>
            <dt>Purpose</dt>
            <dd>{event.detail}</dd>
          </div>
        )}
        <div>
          <dt>Currently unused</dt>
          <dd>{format(remaining(job))} XLM</dd>
        </div>
        {event.hash && (
          <div>
            <dt>Stellar</dt>
            <dd>
              <Tx hash={event.hash} />
            </dd>
          </div>
        )}
      </dl>
      <div className="actions">
        <button className="btn" onClick={() => w.open('report')}>
          Job report
        </button>
        <button className="btn primary" onClick={() => w.open(null)}>
          Done
        </button>
      </div>
    </Modal>
  );
}

export function Report({ w, job }: { w: Workspace; job: Job }) {
  const rule = job.rule;
  return (
    <Modal w={w} title="Job report">
      <p>
        {rule
          ? 'Stellar Testnet · Last observed totals and available receipts.'
          : 'Demo mode · Simulated records only.'}
      </p>
      <h3>{job.name}</h3>
      <dl>
        <div>
          <dt>Worker</dt>
          <dd>{job.workerName}</dd>
        </div>
        <SupplierRow job={job} />
        <div>
          <dt>Access</dt>
          <dd>{status(job, w.now)}</dd>
        </div>
        <div>
          <dt>Budget</dt>
          <dd>{format(job.budget)} XLM</dd>
        </div>
        <div>
          <dt>Spent</dt>
          <dd>{format(job.spent)} XLM</dd>
        </div>
        <div>
          <dt>Unused</dt>
          <dd>{format(remaining(job))} XLM</dd>
        </div>
        {rule && (
          <>
            <div>
              <dt>Owner</dt>
              <dd>
                <Address value={w.owner} />
              </dd>
            </div>
            <div>
              <dt>Signer</dt>
              <dd>
                <Address value={rule.worker} />
              </dd>
            </div>
            <div>
              <dt>Rule</dt>
              <dd>
                #{rule.id} · Through ledger {rule.validUntil}
              </dd>
            </div>
            <div>
              <dt>Last read</dt>
              <dd>Ledger {rule.ledger}</dd>
            </div>
          </>
        )}
      </dl>
      {partialReceipts(job) && (
        <p className="notice warning">Receipts are incomplete. Totals use the last policy read.</p>
      )}
      <button className="btn primary wide" onClick={() => window.print()}>
        <Printer />
        Print or save PDF
      </button>
      <button className="btn wide" onClick={() => downloadReport(job, w.owner, Date.now())}>
        <Download />
        Download report (.json)
      </button>
      {w.history.length > 0 && (
        <>
          <h3>Earlier jobs in this tab</h3>
          {w.history.map((item, i) => (
            <button
              key={i}
              className="btn wide archive"
              onClick={() => downloadReport(item.job, item.owner, Date.now())}
            >
              <Download />
              {item.job.name} · {format(item.job.spent)} XLM spent
            </button>
          ))}
        </>
      )}
    </Modal>
  );
}

export function WalkthroughLink() {
  return (
    <a
      className="text-link walkthrough"
      href="./Aala-demo.mp4?v=2"
      target="_blank"
      rel="noreferrer"
    >
      Watch the 55-second spending cap demo <ArrowUpRight size={16} />
    </a>
  );
}

export function Guide({ w }: { w: Workspace }) {
  return (
    <Modal w={w} title="How Ààlà works">
      <p>
        <strong lang="yo">Ààlà</strong> means “limit” in Yorùbá. You choose who a worker can pay,
        how much they can spend and when access ends. You keep your key and any unused money.
      </p>
      <WalkthroughLink />
      <section className="steps">
        <div>
          <KeyRound />
          <div>
            <h3>Set a job limit</h3>
            <p>
              The owner uses a passkey to approve a worker, one supplier address, a total XLM budget
              and an expiry.
            </p>
          </div>
        </div>
        <div>
          <ArrowUpRight />
          <div>
            <h3>Pay from the job</h3>
            <p>
              The worker signs each purchase. On Testnet the smart account checks the supplier
              address and counts every payment toward one limit.
            </p>
          </div>
        </div>
        <div>
          <ShieldCheck />
          <div>
            <h3>Close access</h3>
            <p>
              The owner can revoke the rule early. Otherwise, access ends automatically at the
              expiry ledger.
            </p>
          </div>
        </div>
      </section>
      {w.mode === 'demo' ? (
        <>
          <p className="notice">
            Try another supplier, pay the approved one, then try going over the limit. Demo mode
            simulates these checks locally.
          </p>
          <button className="btn wide" onClick={() => w.open('proof')}>
            <ShieldCheck />
            See Testnet proof
          </button>
          <button className="btn primary wide" onClick={() => w.switchMode('owner')}>
            Open Stellar Testnet <ArrowUpRight />
          </button>
        </>
      ) : (
        <button className="btn wide" onClick={() => w.switchMode('demo')}>
          Explore the simulated job
        </button>
      )}
    </Modal>
  );
}

export function JobStatement({ w, job }: { w: Workspace; job: Job }) {
  const rule = job.rule;
  return (
    <article className="statement">
      <div className="section-title">
        <h2>Ààlà / Job report</h2>
        <strong>{rule ? 'Stellar Testnet' : 'Demo mode • simulated'}</strong>
      </div>
      <h1>{job.name}</h1>
      <p>
        {job.workerName} · {status(job, w.now)} · {new Date(w.now).toLocaleString()}
      </p>
      <div className="summary">
        {[
          ['Limit', job.budget],
          ['Spent', job.spent],
          ['Unused', remaining(job)],
        ].map(([name, value]) => (
          <div key={name}>
            <small>{name}</small>
            <h2>{format(Number(value))} XLM</h2>
          </div>
        ))}
      </div>
      {rule ? (
        <>
          <p>
            Rule #{rule.id} · Valid through ledger {rule.validUntil} · Last read at ledger{' '}
            {rule.ledger}
          </p>
          <p>
            Owner <code>{w.owner}</code>
          </p>
          <p>
            Worker <code>{rule.worker}</code>
          </p>
          {rule.supplierPolicy && (
            <p>
              Supplier policy <code>{rule.supplierPolicy}</code>
            </p>
          )}
        </>
      ) : (
        <p>Scheduled expiry {new Date(job.expiresAt).toLocaleString()}</p>
      )}
      <p>
        {job.supplier ? (
          <>
            Approved supplier <code>{job.supplier}</code>
          </>
        ) : (
          'Any recipient is allowed.'
        )}
      </p>
      <h3>Activity</h3>
      {partialReceipts(job) && (
        <strong>Partial receipts. Totals use the last recorded policy state.</strong>
      )}
      {job.events.map((event, i) => (
        <section key={i}>
          <div className="section-title">
            <strong>{event.title}</strong>
            <b>
              {info[event.kind].status} {event.amount ? format(event.amount) + ' XLM' : ''}
            </b>
          </div>
          <p>
            {new Date(event.time).toLocaleString()} · {event.detail}
          </p>
          {event.kind === 'blocked' && (
            <p>
              {blockLabel(event)}
              {event.denial &&
                ` · Simulation error ${event.denial.code} at ledger ${event.denial.ledger}`}
            </p>
          )}
          {rule && event.recipient && (
            <p>
              Recipient <code>{event.recipient}</code>
            </p>
          )}
          {event.hash && (
            <a href={explorer(event.hash)}>
              Stellar transaction <code>{event.hash}</code>
            </a>
          )}
        </section>
      ))}
      <p>
        {rule
          ? 'Totals reflect the last spending policy read. Names and purchase notes are local labels. Follow transaction links to see the corresponding Testnet records.'
          : 'This is a simulated job. No funds moved.'}{' '}
        Blocked attempts are excluded from spending.
      </p>
    </article>
  );
}
