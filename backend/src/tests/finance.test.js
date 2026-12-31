const test = require('node:test');
const assert = require('node:assert/strict');
const parseCsv = require('../services/parseCsv');
const analyzeData = require('../tools/analyzeData');
const generateReport = require('../tools/generateReport');
const inr = require('../utils/inr');

function parse(lines) {
  return parseCsv(Buffer.from('date,type,category,amount\n' + lines));
}

test('parser supports BOM, reordered columns and quoted fields, and drops unused data', () => {
  const csv = '\uFEFFamount,category,note,date,type\r\n0.07,"Office, rent",unused,2024-02-29,expense';
  assert.deepEqual(parseCsv(Buffer.from(csv)), [
    { date: '2024-02-29', type: 'expense', category: 'Office, rent', amountPaise: 7 },
  ]);
  assert.throws(() => parseCsv(Buffer.from('date,type,category,amount,amount\n2026-01-01,revenue,A,1,2')), /unique/);
});

test('zero-value expenses count as transactions without a spending leader', () => {
  const summary = analyzeData(parse('2026-01-01,expense,Travel,0\n2026-01-03,revenue,Sales,10'));
  assert.equal(summary.transactionCount, 2);
  assert.equal(summary.highestExpense, null);
  assert.deepEqual(summary.expensesByCategory, []);
  assert.match(generateReport(summary), /Highest expense: None/);
});

test('largest safe paise value formats exactly and one more paisa fails', () => {
  const rows = parse('2026-12-31,expense,Equipment,90071992547409.91\n2027-01-01,expense,Tax,0.01');
  const december = analyzeData(rows, '2026-12');
  assert.equal(december.netProfitPaise, -Number.MAX_SAFE_INTEGER);
  assert.equal(inr(december.netProfitPaise), '-₹9,00,71,99,25,47,409.91');
  assert.throws(() => analyzeData(rows), { status: 422 });
});

test('exactly 10,000 records are accepted and accumulated in paise', () => {
  const summary = analyzeData(parse('2026-12-01,revenue,Sales,0.01\n'.repeat(10000)));
  assert.equal(summary.transactionCount, 10000);
  assert.equal(summary.netProfitPaise, 10000);
});
