// Read-only network smoke test for the archived run. No account or passkey.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';
import ledgers from '../docs/run/confirmed.json' with { type: 'json' };

const server = process.env.SITESPEND_LOCAL_APP
  ? null
  : await preview({ preview: { host: 'localhost', port: 4180, open: false } });
const base = process.env.SITESPEND_LOCAL_APP || server.resolvedUrls.local[0];
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.SITESPEND_CHROMIUM });
  const page = await browser.newPage();
  const errors = [];
  const requested = new Set();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === new URL(base).origin) return route.continue();
    if (request.method() === 'POST') {
      const { method, params } = request.postDataJSON();
      if (method === 'getTransaction' && Object.hasOwn(ledgers, params.hash)) {
        requested.add(params.hash);
        return route.continue();
      }
    }
    errors.push('Unexpected external request to ' + url.origin);
    return route.abort();
  });
  await page.goto(base + '#proof');
  const proof = page.getByRole('dialog');
  await proof.getByRole('button', { name: 'Check receipts on Stellar' }).click();
  const status = await proof.getByRole('status').innerText({ timeout: 60_000 });
  console.log(status);
  assert.deepEqual(errors, []);
  assert.equal(requested.size, 5);
  assert.match(
    status,
    /All five transactions matched/,
    'Live verification incomplete. Only available Testnet records can be verified. Run npm test to check the archived envelopes offline.',
  );
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await proof.locator('.proof-list span svg').count(), 5);
    assert.ok(await proof.evaluate((el) => el.scrollWidth <= el.clientWidth));
  }
} finally {
  await browser?.close();
  await server?.close();
}
