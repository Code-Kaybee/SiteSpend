// Opt-in only. Deploys and funds a throwaway account and spends Testnet XLM.
// The browser runs the built UI. No mocked RPC, passkey secrets or saved sessions.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { preview } from 'vite';

const out = 'artifacts/testnet/' + new Date().toISOString().replace(/[:.]/g, '-');
await mkdir(out, { recursive: true });
const server = await preview({ preview: { host: 'localhost', port: 4173, open: false } });
const base = server.resolvedUrls.local[0];
const confirmed = new Map();
const envelopes = {};
const pageErrors = [];
let submissions = 0;
let browser;

async function openPage(url, viewport) {
  // Each page has its own isolated storage. Only the owner gets an authenticator.
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(20_000);
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.postDataJSON()?.method === 'sendTransaction') submissions++;
  });
  page.on('response', async (response) => {
    const request = response.request();
    if (request.method() !== 'POST' || request.postDataJSON()?.method !== 'getTransaction') return;
    const { result } = await response.json().catch(() => ({}));
    if (result?.status !== 'SUCCESS' || confirmed.has(result.txHash)) return;
    envelopes[result.txHash] = result.envelopeXdr;
    confirmed.set(result.txHash, result.ledger);
    console.log('Confirmed', result.ledger, result.txHash);
  });
  await page.goto(url);
  await idle(page);
  return page;
}

async function idle(page) {
  await page.locator('main').waitFor();
  await page.locator('.notice[role=status]').waitFor({ state: 'hidden', timeout: 120_000 });
  if (await page.getByRole('alert').count())
    throw new Error(await page.getByRole('alert').innerText());
}
async function click(page, name) {
  const root = (await page.getByRole('dialog').count()) ? page.getByRole('dialog') : page;
  await root.getByRole('button', { name, exact: true }).first().click();
  await idle(page);
}
async function saveReport(page, name) {
  const pending = page.waitForEvent('download');
  await click(page, 'Download report (.json)');
  const file = out + '/' + name + '.json';
  await (await pending).saveAs(file);
  return JSON.parse(await readFile(file, 'utf8'));
}
async function snapshot(page, name) {
  await page.bringToFront();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out + '/' + name + '.png', animations: 'disabled' });
}

try {
  browser = await chromium.launch({ executablePath: process.env.AALA_CHROMIUM });
  const owner = await openPage(base + '#testnet', { width: 1366, height: 920 });
  const devtools = await owner.context().newCDPSession(owner);
  await devtools.send('WebAuthn.enable');
  await devtools.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  console.log('Creating Testnet smart account using a virtual WebAuthn authenticator');
  await click(owner, 'Create owner passkey');
  const address = await owner.locator('main code').innerText();
  assert.match(address, /^C[A-Z2-7]{55}$/);
  await click(owner, 'New job');
  await click(owner, 'Worker phone');
  const invitation = await owner
    .getByRole('link', { name: 'Open worker tab' })
    .getAttribute('href');
  assert.equal(invitation, base + '#worker=' + address);
  const worker = await openPage(invitation, { width: 390, height: 844 });
  const signer = await worker.locator('main code').innerText();
  await owner.getByLabel('Worker name').fill('Tunde Adeyemi');
  await owner.getByLabel('Worker public key').fill(signer);
  await click(owner, 'Create Testnet supplier');
  const supplier = await owner.getByLabel('Supplier public address').inputValue();
  assert.match(supplier, /^G[A-Z2-7]{55}$/);
  assert.notEqual(supplier, signer);
  await snapshot(owner, 'permission');
  await click(owner, 'Authorize with passkey');
  await click(worker, 'Find job');
  await snapshot(worker, 'worker-start');
  assert.equal(await worker.locator('.total').innerText(), '5.00 XLM');
  assert.equal(await owner.getByRole('button', { name: 'Make payment' }).count(), 0);
  console.log('Worker connected to', address);
  const beforeSupplier = submissions;
  await click(worker, 'Try other supplier');
  assert.equal(await worker.getByLabel('Amount in XLM').inputValue(), '3');
  await click(worker, 'Check supplier');
  await worker.getByText(/error 4101 during signed simulation/i).waitFor();
  assert.equal(submissions, beforeSupplier, 'The supplier check must never submit');
  await snapshot(worker, 'supplier-blocked');
  await click(worker, 'Done');
  assert.equal(await worker.locator('.total').innerText(), '5.00 XLM');
  console.log('Wrong supplier blocked before submission, full budget remains');
  await click(worker, 'Make payment');
  assert.equal(await worker.getByLabel('Amount in XLM').inputValue(), '3');
  await worker.getByLabel('Purchase note').fill('Pipe fittings');
  await snapshot(worker, 'payment');
  await click(worker, 'Send Testnet XLM');
  await worker.getByText('The payment settled on Stellar Testnet.').waitFor();
  await snapshot(worker, 'receipt');
  await click(worker, 'Done');
  assert.equal(await worker.locator('.total').innerText(), '2.00 XLM');
  const before = submissions;
  await click(worker, 'Try over limit');
  await click(worker, 'Check spending limit');
  await worker.getByText(/error 3221 during signed simulation/i).waitFor();
  assert.equal(submissions, before, 'The over-limit check must never submit');
  await snapshot(worker, 'blocked');
  await click(worker, 'Job report');
  const receipt = await saveReport(worker, 'worker');
  const wrong = receipt.events.find((e) => e.blockReason === 'supplier');
  const denial = receipt.events.find((e) => e.blockReason === 'budget');
  assert.equal(receipt.supplier, supplier);
  assert.equal(wrong.amount, 3);
  assert.equal(wrong.denial.code, 4101);
  assert.notEqual(wrong.recipient, supplier);
  assert.equal(wrong.hash, undefined);
  const payment = receipt.events.find((e) => e.kind === 'payment');
  assert.equal(payment.recipient, supplier);
  assert.equal(denial.recipient, supplier);
  assert.equal(denial.amount, 3);
  assert.equal(denial.denial.code, 3221);
  assert.equal(denial.hash, undefined);
  assert.equal(receipt.spentXLM, 3);
  assert.equal(receipt.unusedXLM, 2);
  console.log('Signed simulation rejected at ledger', denial.denial.ledger);
  await click(worker, 'Close');
  await click(owner, 'Refresh from Stellar');
  assert.equal(await owner.locator('.total').innerText(), '2.00 XLM');
  await owner.getByText('Stellar transfer', { exact: true }).waitFor();
  await snapshot(owner, 'owner');
  await click(owner, 'Revoke access');
  await snapshot(owner, 'revoke');
  await click(owner, 'Revoke access');
  await click(owner, 'Job report');
  const report = await saveReport(owner, 'owner');
  assert.equal(report.status, 'Revoked');
  assert.equal(report.ownerAccount, address);
  assert.equal(report.workerPublicKey, signer);
  assert.equal(report.supplier, supplier);
  assert.equal(report.supplierPolicy, receipt.supplierPolicy);
  assert.equal(report.unusedXLM, 2);
  assert.equal(report.partialReceipts, false);
  assert.equal(report.events.find((e) => e.kind === 'payment').hash, payment.hash);
  for (const kind of ['grant', 'payment', 'revoke']) {
    const event = report.events.find((e) => e.kind === kind);
    assert.ok(confirmed.has(event.hash), 'No RPC confirmation for ' + kind);
  }
  await owner.pdf({ path: out + '/job-report.pdf', format: 'A4', printBackground: true });
  await click(worker, 'Refresh from Stellar');
  await worker.locator('.heading .badge').filter({ hasText: 'Revoked' }).waitFor();
  assert.equal(await worker.getByRole('button', { name: 'Make payment' }).count(), 0);
  await snapshot(worker, 'revoked');
  assert.equal(confirmed.size, 5);
  await writeFile(
    out + '/confirmed.json',
    JSON.stringify(Object.fromEntries(confirmed), null, 2) + '\n',
  );
  await writeFile(out + '/envelopes.json', JSON.stringify(envelopes, null, 2) + '\n');
  assert.deepEqual(pageErrors, []);
  console.log('Passed. Both sessions saw revocation. Receipts saved to ' + out);
} finally {
  await browser?.close();
  await server.close();
}
