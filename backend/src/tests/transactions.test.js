const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const app = require('../server');
const { createStore } = require('../services/datasets');

const sample = readFileSync(path.join(__dirname, '../../../sample.csv'));
const header = 'date,type,category,amount\n';
let server;
let base;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port + '/api';
});
after(() => server.close());

async function post(route, body, status) {
  const response = await fetch(base + route, {
    method: 'POST',
    headers: body instanceof FormData ? {} : { 'Content-Type': 'application/json' },
    body: body instanceof FormData ? body : JSON.stringify(body),
  });
  const data = await response.json();
  assert.equal(response.status, status, JSON.stringify(data).slice(0, 200));
  if (status >= 400) assert.ok(data.error);
  return data;
}

function upload(csv, status = 201, field = 'file', name = 'demo.csv') {
  const form = new FormData();
  form.append(field, new Blob([csv]), name);
  return post('/upload', form, status);
}

function summary(datasetId, month, status = 200) {
  return post('/agent/summary', { datasetId, month }, status);
}

test('sample monthly report, absent month and invalid filters', async () => {
  const { datasetId, rowCount } = await upload(sample);
  assert.equal(rowCount, 4);
  const { summary: data, report } = await summary(datasetId, '2026-12');
  assert.deepEqual(data, {
    month: '2026-12', transactionCount: 4, revenuePaise: 85000000,
    expensesPaise: 52000000, netProfitPaise: 33000000,
    expensesByCategory: [
      { category: 'Maintenance', amountPaise: 32000000 },
      { category: 'Operations', amountPaise: 20000000 },
    ],
    highestExpense: { category: 'Maintenance', amountPaise: 32000000 },
  });
  assert.match(report, /Net profit: ₹3,30,000\.00/);
  assert.match((await summary(datasetId, '2026-11', 404)).error, /No data/);
  await summary(datasetId, '2026-13', 400);
  await summary(datasetId, ['2026-12'], 400);
});

test('separate uploads, exact decimals, grouped expenses and monthly losses', async () => {
  const first = await upload(header + '2024-02-29,revenue,Sale,0.10\n2024-02-29,revenue,Sale,0.2\n' +
    '2024-03-01,expense,"Rent, tax",0.16\n2024-03-02,expense,"Rent, tax",0.15');
  const second = await upload(sample);
  assert.notEqual(first.datasetId, second.datasetId);
  const feb = await summary(first.datasetId, '2024-02');
  assert.equal(feb.summary.highestExpense, null);
  assert.equal(feb.summary.revenuePaise, 30);
  const all = await summary(first.datasetId, 'all');
  assert.equal(all.summary.highestExpense.amountPaise, 31);
  assert.equal(all.summary.netProfitPaise, -1);
  assert.match(all.report, /-₹0\.01/);
  assert.equal((await summary(second.datasetId)).summary.transactionCount, 4);
});

test('missing and unknown datasets', async () => {
  await summary(undefined, 'all', 400);
  await summary('unknown', 'all', 404);
});

test('invalid uploads fail without storing partial data', async () => {
  await post('/upload', new FormData(), 400);
  await upload(sample, 400, 'wrong');
  await upload(sample, 400, 'file', 'fake.txt');
  for (const csv of ['', header, 'date,type\n2026-01-01,revenue',
    header + '2026-01-01,revenue,Sales', header + '"unfinished',
    header + '2026-02-29,revenue,Sales,1', header + '2026-01-01,other,Sales,1',
    header + '2026-01-01,expense, ,1', Buffer.from([255])]) {
    await upload(csv, 400);
  }
  for (const amount of ['', '-1', 'NaN', '1.234', '2e3', '90071992547409.92']) {
    await upload(header + '2026-01-01,revenue,Sales,' + amount, 400);
  }
});

test('file and transaction limits', async () => {
  const exact = header + '2026-01-01,revenue,Test,0';
  await upload(exact.padEnd(1024 * 1024, '\n'));
  await upload('x'.repeat(1024 * 1024 + 1), 413);
  await upload(header + '2026-01-01,revenue,Test,0\n'.repeat(10001), 413);
});

test('unsafe sums return 422 even when individual amounts are valid', async () => {
  const { datasetId } = await upload(header +
    '2026-01-01,revenue,Sale,90071992547409.91\n2026-01-02,revenue,Sale,0.01');
  await summary(datasetId, 'all', 422);
});

test('capacity is bounded and expiry frees a slot', () => {
  let time = 0;
  const store = createStore({ capacity: 1, ttl: 100, now: () => time });
  const id = store.save([1]);
  assert.throws(() => store.save([2]), /full/);
  assert.deepEqual(store.get(id), [1]);
  time = 100;
  assert.throws(() => store.get(id), /expired/);
  assert.ok(store.save([2]));
});

test('expired IDs return 404 over HTTP and a fresh upload works', async t => {
  const clock = Date.now();
  let time = clock;
  t.mock.method(Date, 'now', () => time);
  const { datasetId } = await upload(sample);
  time += 30 * 60 * 1000;
  assert.match((await summary(datasetId, 'all', 404)).error, /expired/);
  const fresh = await upload(sample);
  assert.equal((await summary(fresh.datasetId, 'all')).summary.netProfitPaise, 33000000);
});
