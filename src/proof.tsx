import { useState } from 'react';
import { ArrowUpRight, Check, ExternalLink, LoaderCircle, ShieldCheck } from 'lucide-react';
import confirmed from '../docs/supplier-run/confirmed.json';
import owner from '../docs/supplier-run/owner.json';
import worker from '../docs/supplier-run/worker.json';
import { explorer } from './job';
import { Address, Modal, WalkthroughLink } from './components';
import type { Workspace } from './use-workspace';
import type { ReceiptStatus } from './evidence';

const recorded = new Date(owner.generatedAt).toLocaleDateString('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const transactions = Object.entries(confirmed).sort((a, b) => a[1] - b[1]);
const titles = [
  'Account created',
  'Account funded',
  `${owner.capXLM} XLM authorized · One supplier`,
  `${owner.spentXLM} XLM paid to supplier`,
  `Access revoked · ${owner.unusedXLM} XLM left`,
];

// A simulation uses the latest closed ledger. If a receipt shares that ledger
// it comes first. Only the submitted transactions have hashes we can check.
const denials = worker.events
  .filter((event) => event.kind === 'blocked')
  .flatMap(({ amount, denial }) => (denial ? [{ amount, ...denial }] : []))
  .sort((a, b) => a.ledger - b.ledger);

export function Proof({ w }: { w: Workspace }) {
  const [checking, setChecking] = useState(false);
  const [results, setResults] = useState<ReceiptStatus[]>([]);
  const count = results.filter((result) => result === 'confirmed').length;
  const archived = results.filter((result) => result === 'archived').length;
  async function verify() {
    setChecking(true);
    setResults([]);
    try {
      const { checkReceipt } = await import('./evidence');
      const responses = await Promise.allSettled(
        transactions.map(([hash, ledger]) => checkReceipt(hash, ledger)),
      );
      setResults(
        responses.map((item) => (item.status === 'fulfilled' ? item.value : 'unavailable')),
      );
    } catch {
      setResults(transactions.map(() => 'unavailable'));
    } finally {
      setChecking(false);
    }
  }
  return (
    <Modal w={w} title="Testnet proof">
      <p>
        {owner.job} · {recorded} UTC
        <br />
        Blocked attempts were simulated and never submitted.
      </p>
      <button className="btn primary wide" disabled={checking} onClick={verify}>
        {checking ? (
          <>
            <LoaderCircle className="spin" />
            Checking receipts…
          </>
        ) : (
          <>
            <ShieldCheck />
            Check receipts on Stellar
          </>
        )}
      </button>
      {results.length > 0 && (
        <p className="note" role="status">
          {count === transactions.length
            ? 'All five transactions matched their Testnet hashes, ledgers and success status.'
            : results.includes('mismatch')
              ? 'A receipt differs from the recorded run. Check the transaction links before relying on these results.'
              : count +
                ' of 5 confirmed live. ' +
                (archived
                  ? archived +
                    ' saved transaction hashes matched offline. Only a live record confirms settlement.'
                  : 'Try again or inspect the explorer links.')}
        </p>
      )}
      <section className="proof-list" aria-label="Transactions and signed simulations">
        {transactions.map(([hash, ledger], i) => (
          <div key={hash}>
            <a href={explorer(hash)} target="_blank" rel="noreferrer">
              <span>{results[i] === 'confirmed' ? <Check /> : i + 1}</span>
              <div>
                <strong>{titles[i]}</strong>
                <small>
                  Ledger {ledger.toLocaleString('en-US')} · {hash.slice(0, 8)}…
                </small>
                {results[i] === 'archived' && (
                  <small>Saved hash matched · Live record unavailable</small>
                )}
                {results[i] === 'mismatch' && <small>Receipt mismatch · Inspect transaction</small>}
                {results[i] === 'unavailable' && <small>Could not check receipt</small>}
              </div>
              <ExternalLink size={16} />
            </a>
            {denials
              .filter(
                (d) => ledger <= d.ledger && d.ledger < (transactions[i + 1]?.[1] ?? Infinity),
              )
              .map((d) => (
                <div key={d.code} className="rejection">
                  <strong>
                    {d.amount} XLM blocked ·{' '}
                    {d.code === 4101 ? 'Unapproved supplier' : 'Over budget'}
                  </strong>
                  <small>
                    Signed simulation · error {d.code} · ledger {d.ledger.toLocaleString('en-US')}
                  </small>
                </div>
              ))}
          </div>
        ))}
      </section>
      <dl>
        <div>
          <dt>Owner account</dt>
          <dd>
            <Address value={owner.ownerAccount} />
          </dd>
        </div>
        <div>
          <dt>Supplier</dt>
          <dd>
            <Address value={owner.supplier} />
          </dd>
        </div>
      </dl>
      <a
        href={`https://stellar.expert/explorer/testnet/contract/${owner.supplierPolicy}`}
        target="_blank"
        className="text-link"
        rel="noreferrer"
      >
        Inspect supplier policy on Stellar Expert <ExternalLink size={16} />
      </a>
      <a href="./Aala-supplier-report.pdf" target="_blank" className="text-link" rel="noreferrer">
        Open the final job report (PDF) <ArrowUpRight size={16} />
      </a>
      <WalkthroughLink />
    </Modal>
  );
}
