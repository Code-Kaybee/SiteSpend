import { useState } from 'react';
import { ArrowUpRight, Check, ExternalLink, LoaderCircle, ShieldCheck } from 'lucide-react';
import report from '../docs/run/job-report.pdf?url';
import confirmed from '../docs/run/confirmed.json';
import owner from '../docs/run/owner.json';
import worker from '../docs/run/worker.json';
import { explorer } from './job';
import { Address, Modal, WalkthroughLink } from './components';
import type { Workspace } from './use-workspace';
import type { ReceiptStatus } from './evidence';

const transactions = Object.entries(confirmed).sort((a, b) => a[1] - b[1]);
const rejection = worker.events.find((event) => event.kind === 'blocked')!;
const titles = [
  'Account created',
  'Account funded',
  '5 XLM authorized',
  '3 XLM paid',
  'Worker access revoked',
];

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
        Recorded on 27 December 2026. The owner gave a second browser permission to spend 5 XLM at
        Yaba Heights.
      </p>
      <div className="balance-line">
        <span>Owner account</span>
        <Address value={owner.ownerAccount} />
      </div>
      <section className="proof-list">
        {transactions.map(([hash, ledger], i) => (
          <div key={hash}>
            {i === 4 && (
              <div className="rejection">
                <strong>Second 3 XLM payment blocked</strong>
                <small>
                  Only {owner.unusedXLM} XLM remained. Signed simulation returned error{' '}
                  {rejection.denial!.code} at ledger{' '}
                  {rejection.denial!.ledger.toLocaleString('en-US')}. No transaction was sent.
                </small>
              </div>
            )}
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
          </div>
        ))}
      </section>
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
      <WalkthroughLink />
      <a href={report} target="_blank" className="text-link" rel="noreferrer">
        Open the final job report (PDF) <ArrowUpRight size={16} />
      </a>
    </Modal>
  );
}
