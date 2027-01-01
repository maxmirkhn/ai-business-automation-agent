import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import app from '../../backend/src/server.js';

test('dashboard with local Express and headless Chrome', async t => {
  process.env.LLM_ENABLED = 'false';
  const api = app.listen(0, '127.0.0.1');
  t.after(() => api.close());
  await once(api, 'listening');
  const server = await createServer({
    configFile: false,
    cacheDir: 'node_modules/.vite-test',
    server: { host: '127.0.0.1', port: 0, proxy: { '/api': 'http://127.0.0.1:' + api.address().port } },
  });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const button = name => page.getByRole('button', { name, exact:true });
  const wait = text => page.getByText(text, {exact:true}).first().waitFor();
  await page.goto(server.resolvedUrls.local[0]);
  await wait('₹3,30,000');
  assert.deepEqual(await page.locator('.metric strong').allTextContents(), ['₹8,50,000','₹5,20,000','₹3,30,000']);
  await wait('61.5%');
  await button('What was my net profit?').click();
  await wait('Net profit for December 2026 was ₹3,30,000.');
  const question = page.getByLabel('Ask AI');
  await question.fill('What was the profit in December 2026?');
  await button('Send question').click();
  await page.getByText(/AI is unavailable/).waitFor();

  await button('View report').click();
  const download = page.waitForEvent('download');
  await page.getByText('Download TXT').click();
  const file = await download;
  assert.equal(file.suggestedFilename(), 'report-2026-12.txt');
  assert.match(await readFile(await file.path(), 'utf8'), /Net profit: ₹3,30,000.00/);
  await button('Close').click();

  for (const width of [375,320]) {
    await page.setViewportSize({ width, height: 740 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  }
  await page.locator('summary').click();
  await page.locator('input[type=month]').fill('2026-11');
  await button('Apply month').click();
  await page.getByText(/No data for 2026-11/).waitFor();
  assert.equal(await page.locator('.metric').count(), 0);
  await button('Show all time').click();
  await wait('₹3,30,000');

  const input = page.locator('input[type=file]');
  await input.setInputFiles({ name:'invalid.csv', mimeType:'text/csv', buffer:Buffer.from('bad') });
  await page.getByText(/Still showing the previous dataset/).waitFor();
  await input.setInputFiles({ name:'custom.csv', mimeType:'text/csv',
    buffer:Buffer.from('date,type,category,amount\n2026-01-01,revenue,Sale,40.05') });
  await wait('₹40.05');
  await wait('No spending in this period.');
  await button('Load sample CSV').click();
  await wait('₹3,30,000');

  // Intercept only the outbound provider request. The browser still calls the real agent.
  const calls = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    calls.push(JSON.parse(options.body));
    const choice = calls.length === 1
      ? { finish_reason:'tool_calls', message:{role:'assistant', tool_calls:[
          {id:'report_1', type:'function', function:{name:'generateReport', arguments:'{"month":"2026-12"}'}},
        ]} }
      : { finish_reason:'stop', message:{role:'assistant', content:'Mock explanation'} };
    return Response.json({ choices:[choice] });
  });
  process.env.LLM_PROVIDER = 'gemini';
  process.env.GEMINI_API_KEY = 'gemini-test-placeholder';
  process.env.LLM_MODEL = 'mock';
  process.env.LLM_API_KEY = 'test-only-placeholder';
  process.env.LLM_ENABLED = 'true';
  await question.fill('Generate a December 2026 report');
  await button('Send question').click();
  await page.getByText(/Mock explanation/).waitFor();
  await page.getByText(/Profit ₹3,30,000/).waitFor();
  assert.equal(calls.length, 2);
  assert.equal(JSON.parse(calls[1].messages.at(-1).content).netProfit, '₹3,30,000.00');
  await button('Open report').click();
  assert.match(await page.locator('dialog pre').innerText(), /Highest expense: Maintenance/);
  await button('Close').click();
  await page.evaluate(() => sessionStorage.setItem('sampleId', 'expired'));
  await page.reload();
  await wait('₹3,30,000');
  assert.notEqual(await page.evaluate(() => sessionStorage.getItem('sampleId')), 'expired');
  await page.route('**/api/**', route => route.abort());
  await page.reload();
  await page.getByText(/Backend unavailable/).waitFor();
  assert.deepEqual(errors, []);
});
