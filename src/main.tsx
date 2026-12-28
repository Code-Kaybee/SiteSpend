import { createRoot } from 'react-dom/client';
import {
  ArrowUpRight,
  Ban,
  ChevronDown,
  CircleHelp,
  Clock3,
  Download,
  FileClock,
  HardHat,
  LayoutDashboard,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShieldEllipsis,
  Wallet,
  WifiOff,
} from 'lucide-react';
import { Activity, Address, Feedback, JobStatement } from './components';
import { Onboarding, Panel } from './flows';
import { format, remaining, status, timeLeft, type Job } from './job';
import { useWorkspace, type Workspace } from './use-workspace';
import './styles.css';

function Header({ w }: { w: Workspace }) {
  return (
    <header>
      <div className="wrap top">
        <button className="brand" onClick={() => w.navigate('overview')}>
          <img alt="" width="34" height="34" src="./mark.svg" />
          <span lang="yo">Ààlà</span>
        </button>
        <nav aria-label="Workspace">
          <button
            aria-current={w.page === 'overview' ? 'page' : undefined}
            onClick={() => w.navigate('overview')}
          >
            <LayoutDashboard />
            Overview
          </button>
          {w.job && (
            <button
              aria-current={w.page === 'activity' ? 'page' : undefined}
              onClick={() => w.navigate('activity')}
            >
              <FileClock />
              Activity
            </button>
          )}
          <button onClick={() => w.open('guide')}>
            <CircleHelp />
            How it works
          </button>
        </nav>
        <div className="tools">
          <button className="mode" onClick={() => w.open('network')}>
            <i className={w.mode === 'demo' ? 'demo' : ''} />
            {w.mode === 'demo' ? 'Demo mode' : 'Stellar Testnet'}
            <ChevronDown size={15} />
          </button>
          <button
            className="avatar"
            title="Account"
            aria-label="Account"
            onClick={() => w.open('account')}
          >
            {w.mode === 'demo' ? 'AO' : w.mode === 'worker' ? 'W' : 'O'}
          </button>
        </div>
      </div>
    </header>
  );
}

function Budget({ job, w }: { job: Job; w: Workspace }) {
  const pct = Math.min((job.spent / job.budget) * 100, 100);
  const canSign = !job.rule || job.rule.canSign;
  return (
    <article className="budget">
      <img className="crane" alt="" src="./site.svg" />
      <div className="budget-content">
        <div className="caption">
          <Wallet size={18} />
          {w.active ? 'Remaining budget' : 'Unused budget'}
        </div>
        <div className={'total ' + (format(remaining(job)).length > 8 ? 'long' : '')}>
          {format(remaining(job))} <span>XLM</span>
        </div>
        <div className="progress">
          <div
            className="track"
            role="progressbar"
            aria-label="Budget spent"
            aria-valuenow={Math.round(pct)}
          >
            <div style={{ width: pct + '%' }} />
          </div>
          <div className="numbers">
            <span>
              <strong>{format(job.spent)}</strong> spent
            </span>
            <span>
              <strong>{format(job.budget)}</strong> limit
            </span>
          </div>
        </div>
        <div className="controls">
          {w.active && canSign ? (
            <>
              <button
                className="btn primary"
                disabled={w.remaining <= 0}
                onClick={() => w.open('pay')}
              >
                <ArrowUpRight size={19} />
                Make payment
              </button>
              <button className="btn ghost" onClick={() => w.open('challenge')}>
                <ShieldEllipsis />
                Try over limit
              </button>
            </>
          ) : (
            <>
              <button className="btn primary" onClick={() => w.open('report')}>
                <Download />
                Job report
              </button>
              {w.active && (
                <button className="btn ghost" onClick={() => w.open('account')}>
                  <Wallet />
                  Account
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}

function Worker({ job, w }: { job: Job; w: Workspace }) {
  return (
    <article className="panel worker">
      <div className="section-title">
        <h2>Worker access</h2>
        <button className="link" onClick={() => w.open('rules')}>
          View rules
        </button>
      </div>
      <div className="who">
        {!job.rule && job.workerName === 'Tunde Adeyemi' ? (
          <img src="./tunde.svg" alt="" width="46" height="46" />
        ) : (
          <div className="symbol">
            <HardHat size={24} />
          </div>
        )}
        <div>
          <h3>{job.workerName}</h3>
          {job.rule ? <Address value={job.rule.worker} /> : <small>Site worker</small>}
        </div>
      </div>
      <dl>
        <div>
          <dt>
            <Clock3 />
            Time left
          </dt>
          <dd>{timeLeft(job, w.now)}</dd>
        </div>
        <div>
          <dt>
            <ShieldCheck />
            Permission
          </dt>
          <dd>{w.active ? 'XLM transfers' : 'None'}</dd>
        </div>
      </dl>
      {w.mode === 'worker' || !w.active ? (
        <button className="btn wide" onClick={() => w.navigate('activity')}>
          <FileClock />
          View activity
        </button>
      ) : (
        <button className="btn wide danger" onClick={() => w.open('revoke')}>
          <Ban size={16} />
          Revoke access
        </button>
      )}
    </article>
  );
}

function App() {
  const w = useWorkspace();
  const { job, now } = w;
  const demo = w.mode === 'demo';
  const state = job && status(job, now);
  return (
    <>
      <div inert={!!w.busy} className="layout">
        <Header w={w} />
        <main className="wrap">
          {!w.panel && <Feedback w={w} />}
          {!demo && w.warning && (
            <div className="notice warning">
              <WifiOff />
              {w.warning}
              {w.owner && (
                <button className="link" onClick={w.refresh}>
                  Refresh
                </button>
              )}
            </div>
          )}
          {job ? (
            <>
              <div className="heading">
                <div className="heading-copy">
                  <div>
                    <h1>{job.name}</h1>
                    <span className={'badge ' + (w.active ? 'green' : 'gray')}>
                      <i />
                      {state}
                    </span>
                  </div>
                  <p>
                    {!w.active
                      ? 'This job is closed. The unused amount stays with the owner.'
                      : demo
                        ? 'Let a worker buy supplies without sharing your wallet key.'
                        : w.mode === 'worker'
                          ? 'Worker view · Keep this tab open to sign payments.'
                          : job.rule?.canSign
                            ? 'Owner and worker in this tab · Reloading loses the worker key.'
                            : 'Owner view · Payments require the original worker key.'}
                  </p>
                </div>
                <div className="actions">
                  {demo ? (
                    <button
                      className="btn square"
                      aria-label="Reset demo"
                      title="Reset demo"
                      onClick={() => w.open('reset')}
                    >
                      <RotateCcw />
                    </button>
                  ) : (
                    <button
                      className="btn square"
                      aria-label="Refresh from Stellar"
                      title="Refresh from Stellar"
                      onClick={w.refresh}
                    >
                      <RefreshCw />
                    </button>
                  )}
                  {demo && (
                    <button className="btn proof-open" onClick={() => w.open('proof')}>
                      <ShieldCheck />
                      Testnet proof
                    </button>
                  )}
                  {w.mode !== 'worker' && (!w.active || demo) ? (
                    <button className="btn dark" onClick={() => w.open('setup')}>
                      <Plus />
                      New job
                    </button>
                  ) : w.active && job.rule?.canSign ? (
                    <button className="btn dark" onClick={() => w.open('report')}>
                      <Download />
                      Job report
                    </button>
                  ) : (
                    <button className="btn dark" onClick={() => w.open('rules')}>
                      <ShieldCheck />
                      Job rules
                    </button>
                  )}
                </div>
              </div>
              {w.page === 'overview' && (
                <div className="grid">
                  <Budget job={job} w={w} />
                  <Worker job={job} w={w} />
                </div>
              )}
              <Activity w={w} job={job} key={w.page + job.name} />
            </>
          ) : (
            <Onboarding w={w} />
          )}
        </main>
        <footer className="wrap">
          <span>
            <svg
              width="20"
              height="20"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <path d="M4 13A8 8 0 0 1 17 6M20 11a8 8 0 0 1-13 7M2 14 22 4M2 20 22 10" />
            </svg>
            Built on Stellar
          </span>
          {demo && (
            <button className="mobile-proof" onClick={() => w.open('proof')}>
              <ShieldCheck size={16} />
              Testnet proof
            </button>
          )}
          <button onClick={() => w.switchMode(demo ? 'owner' : 'demo')}>
            {demo ? 'Open Stellar Testnet' : 'Explore demo mode'} <ArrowUpRight size={15} />
          </button>
        </footer>
      </div>
      <Panel w={w} key={w.panel} />
      {job && w.panel === 'report' && <JobStatement w={w} job={job} />}
    </>
  );
}
createRoot(document.getElementById('app')!).render(<App />);
