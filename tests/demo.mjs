import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = process.env.AALA_LOCAL_APP
  ? null
  : await preview({
      preview: { host: 'localhost', port: 4179, strictPort: true, open: false },
    });
const base = process.env.AALA_LOCAL_APP || server.resolvedUrls.local[0];
let browser;

async function exerciseDemo(width, height, mobile) {
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    serviceWorkers: 'block',
  });
  page.setDefaultTimeout(25_000);
  const failures = [];
  const lookups = new Set();
  let checkingProof = false;
  page.on('pageerror', (error) => failures.push(error.message));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(base).origin) return route.continue();
    if (checkingProof && route.request().method() === 'POST') {
      const request = route.request().postDataJSON();
      if (request?.method === 'getTransaction') {
        lookups.add(request.params.hash);
        return route.abort('internetdisconnected');
      }
    }
    failures.push('Unexpected external request to ' + url.origin);
    return route.abort();
  });
  const dialog = page.getByRole('dialog');
  const press = (name, root = dialog) => {
    const button = root.getByRole('button', { name, exact: true });
    return mobile ? button.tap() : button.click();
  };
  const remaining = (amount) =>
    page
      .locator('.budget')
      .getByText(amount + '.00 XLM', { exact: true })
      .waitFor();

  await page.goto(base);
  await remaining(5);
  assert.match(await page.title(), /^Ààlà/);
  const brand = page.getByRole('button', { name: 'Ààlà', exact: true });
  const logo = brand.getByRole('img', { name: 'Ààlà', exact: true });
  assert.equal(await logo.getAttribute('lang'), 'yo');
  await press('How it works', page);
  await dialog.getByText(/means “limit” in Yorùbá/).waitFor();
  await press('Close');
  await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
  assert.equal(await page.locator('main .budget .crane').count(), 1);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (mobile) {
    const proof = await page
      .getByRole('button', { name: 'Testnet proof', exact: true })
      .boundingBox();
    assert.ok(proof && proof.y >= 0 && proof.y + proof.height <= height);
  }
  await press('Try other supplier', page);
  assert.equal(await dialog.getByLabel('Amount in XLM').inputValue(), '3');
  await press('Check supplier');
  await dialog.getByText('Supplier not approved').waitFor();
  await press('Done');
  await remaining(5);
  await press('Make payment', page);
  assert.equal(await dialog.getByLabel('Amount in XLM').inputValue(), '3');
  await press('Simulate payment');
  await dialog.getByText('Payment receipt').waitFor();
  await press('Done');
  await remaining(2);
  await press('Try over limit', page);
  assert.equal(await dialog.getByLabel('Amount in XLM').inputValue(), '3');
  await press('Check spending limit');
  await dialog.getByText('Over budget').waitFor();
  await press('Done');
  await remaining(2);
  await press('Revoke access', page);
  await press('Revoke access');
  await press('Job report');
  const pending = page.waitForEvent('download');
  await press('Download report (.json)');
  const download = await pending;
  assert.match(download.suggestedFilename(), /^aala-demo-\d+\.json$/);
  const report = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.match(report.network, /Simulation/);
  assert.equal(report.status, 'Revoked');
  assert.equal(report.supplier, 'Yaba Plumbing Supply');
  assert.deepEqual(
    report.events.filter((e) => e.kind === 'blocked').map((e) => e.blockReason),
    ['budget', 'supplier'],
  );
  assert.deepEqual([report.capXLM, report.spentXLM, report.unusedXLM], [5, 3, 2]);
  assert.deepEqual(
    report.events.slice(0, 4).map((e) => [e.kind, e.amount]),
    [
      ['revoke', undefined],
      ['blocked', 3],
      ['payment', 3],
      ['blocked', 3],
    ],
  );
  await page.emulateMedia({ media: 'print' });
  await page.locator('.statement').getByText('Ààlà / Job report').waitFor();
  await page.locator('.statement').getByText('Demo mode • simulated').waitFor();
  assert.ok((await page.pdf()).length > 1000);
  await page.emulateMedia({ media: 'screen' });
  await press('Close');
  assert.equal(await page.getByRole('button', { name: 'Make payment' }).count(), 0);
  if (mobile) await press('Demo mode', page);
  await press('Reset demo', mobile ? dialog : page);
  await press('Reset demo');
  await remaining(5);
  assert.ok(await page.getByRole('button', { name: 'Make payment' }).isEnabled());
  await press('Testnet proof', page);
  assert.equal(await dialog.locator('.proof-list').getByRole('link').count(), 5);
  const video = await dialog.getByRole('link', { name: /55-second/ }).getAttribute('href');
  assert.equal(video, './Aala-demo.mp4?v=2');
  const media = await page.request.get(new URL(video, base).href, {
    headers: { Range: 'bytes=0-63' },
  });
  assert.match(media.headers()['content-type'], /^video\/mp4/);
  assert.equal((await media.body()).toString('ascii', 4, 8), 'ftyp');
  const pdf = await dialog.getByRole('link', { name: /final job report/ }).getAttribute('href');
  assert.equal(pdf, './Aala-supplier-report.pdf');
  const file = await page.request.get(new URL(pdf, base).href);
  assert.equal((await file.body()).toString('ascii', 0, 5), '%PDF-');
  await dialog.getByText(/error 4101/).waitFor();
  await dialog.getByText(/error 3221/).waitFor();
  checkingProof = true;
  await press('Check receipts on Stellar');
  await dialog
    .getByText(/0 of 5 confirmed live. 5 saved transaction hashes matched offline/)
    .waitFor();
  assert.equal(lookups.size, 5);
  assert.equal(await dialog.locator('.proof-list span svg').count(), 0);
  checkingProof = false;
  await press('Close');
  // Exercise lazy SDK initialization without creating an account or calling RPC.
  await press('Open Stellar Testnet', page);
  await page.getByRole('button', { name: 'Create owner passkey' }).waitFor();
  await page.locator('.notice[role=status]').waitFor({ state: 'hidden' });
  assert.deepEqual(await page.getByRole('alert').allTextContents(), []);
  assert.deepEqual(failures, []);
  await page.close();
  console.log('Demo passed at ' + width + '×' + height);
}

try {
  browser = await chromium.launch({
    executablePath: process.env.AALA_CHROMIUM,
  });
  await exerciseDemo(1440, 935, false);
  await exerciseDemo(390, 844, true);
} finally {
  await browser?.close();
  await server?.close();
}
