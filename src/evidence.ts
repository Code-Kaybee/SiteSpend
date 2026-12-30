import {
  Address,
  Networks,
  TransactionBuilder,
  scValToNative,
  xdr,
  type rpc,
} from '@stellar/stellar-sdk';
import { LEDGERS_PER_DAY, stroopsToXlm } from 'smart-account-kit';
import { nativeToken, server, spendingPolicy } from './stellar';

type Payment = { hash: string; amount: number; recipient: string; time: number };
type Event = rpc.Api.EventResponse;

export type ReceiptStatus = 'confirmed' | 'archived' | 'mismatch' | 'unavailable';

function matchesEnvelope(envelope: string, hash: string) {
  const transaction = TransactionBuilder.fromXdr(envelope, Networks.TESTNET);
  return xdr.encodeBytes(transaction.hash(), 'hex') === hash;
}

export async function checkReceipt(hash: string, ledger: number): Promise<ReceiptStatus> {
  const result = await server.getTransaction(hash).catch(() => null);
  if (!result || result.status === 'NOT_FOUND') {
    // An archived envelope only establishes the transaction contents.
    // Only a live RPC response can confirm success and ledger inclusion here.
    const { default: envelopes } = await import('../docs/supplier-run/envelopes.json');
    const saved = (envelopes as Record<string, string>)[hash];
    if (!saved) return 'unavailable';
    return matchesEnvelope(saved, hash) ? 'archived' : 'mismatch';
  }
  if (result.status !== 'SUCCESS' || result.ledger !== ledger || result.txHash !== hash)
    return 'mismatch';
  return matchesEnvelope(result.envelopeXdr.toXdr('base64'), hash) ? 'confirmed' : 'mismatch';
}

// One job is open at a time. Retain only matched receipts, never signing material.
let lastRead: { job: string; through: number; payments: Payment[] } | undefined;

function matchPayments(events: Event[], owner: string, ruleId: number): Payment[] {
  const transactions = new Map<string, Event[]>();
  for (const event of events) {
    if (event.inSuccessfulContractCall === false || event.type !== 'contract') continue;
    if (scValToNative(event.topic[1]) !== owner) continue;
    const group = transactions.get(event.txHash) ?? [];
    group.push(event);
    transactions.set(event.txHash, group);
  }

  const payments: Payment[] = [];
  for (const [hash, group] of transactions) {
    // Ààlà sends a single direct transfer. A policy authorization alone
    // does not prove settlement. Omit ambiguous multi-payment transactions.
    if (group.length !== 2) continue;
    const policy = group.find((e) => e.contractId?.contractId() === spendingPolicy);
    const transfer = group.find((e) => e.contractId?.contractId() === nativeToken);
    if (!policy || !transfer || policy.operationIndex !== transfer.operationIndex) continue;

    const data = scValToNative(policy.value);
    if (data?.context_rule_id !== ruleId) continue;
    const call = data.context?.[1];
    const recipient = scValToNative(transfer.topic[2]);
    const amount = scValToNative(transfer.value);
    const time = Date.parse(transfer.ledgerClosedAt);
    if (
      data.context?.[0] !== 'Contract' ||
      call?.contract !== nativeToken ||
      call.fn_name !== 'transfer' ||
      call.args?.[0] !== owner ||
      call.args[1] !== recipient ||
      call.args[2] !== amount ||
      data.amount !== amount ||
      typeof recipient !== 'string' ||
      typeof amount !== 'bigint' ||
      amount <= 0n ||
      !Number.isSafeInteger(Number(amount)) ||
      !Number.isFinite(time) ||
      !/^[0-9a-f]{64}$/i.test(hash)
    )
      continue;
    payments.push({ hash, amount: stroopsToXlm(amount), recipient, time });
  }
  return payments;
}

/** Read direct, settled XLM payments through the policy snapshot's ledger, newest first. */
export async function readPayments(
  owner: string,
  ruleId: number,
  ledger: number,
  validUntil: number,
): Promise<Payment[]> {
  const job = `${owner}/${ruleId}/${validUntil}`;
  const through = Math.min(ledger, validUntil);
  const previous = lastRead?.job === job && lastRead.through <= through ? lastRead : undefined;
  const payments = previous?.payments.slice() ?? [];
  const from = Address.fromString(owner).toScVal().toXdr('base64');
  const symbol = (name: string) => xdr.ScVal.scvSymbol(name).toXdr('base64');
  const filters: rpc.Api.EventFilter[] = [
    {
      type: 'contract',
      contractIds: [spendingPolicy],
      topics: [[symbol('spending_limit_enforced'), from]],
    },
    {
      type: 'contract',
      contractIds: [nativeToken],
      topics: [[symbol('transfer'), from, '*', '*']],
    },
  ];

  // Jobs last at most 24 hours. RPC scans at most 10,000 ledgers per request,
  // with an exclusive end. Only request previously unseen ledgers on refresh.
  let startLedger = previous ? previous.through + 1 : Math.max(1, validUntil - LEDGERS_PER_DAY);
  while (startLedger <= through) {
    const endLedger = Math.min(through + 1, startLedger + 10_000);
    const page = await server.getEvents({ startLedger, endLedger, filters, limit: 2_000 });
    if (page.latestLedger < endLedger - 1 || page.cursor === page.events.at(-1)?.id) {
      throw new Error('Stellar returned incomplete payment history for this job.');
    }
    payments.unshift(...matchPayments(page.events, owner, ruleId).reverse());
    startLedger = endLedger;
  }
  lastRead = { job, through, payments };
  return payments.slice();
}
