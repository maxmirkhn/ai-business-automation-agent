const InputError = require('../utils/inputError');

function addPaise(total, amount) {
  const sum = total + amount;
  if (!Number.isSafeInteger(sum)) throw new InputError('Total exceeds safe range in paise', 422);
  return sum;
}

function analyzeData(rows, month = 'all') {
  if (month !== 'all' && (typeof month !== 'string' || !/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month))) {
    throw new InputError('Use YYYY-MM or all for month');
  }
  let transactionCount = 0;
  let revenuePaise = 0;
  let expensesPaise = 0;
  const categories = new Map();

  for (const { date, type, category, amountPaise } of rows) {
    if (month !== 'all' && date.slice(0, 7) !== month) continue;
    transactionCount++;
    if (type === 'revenue') {
      revenuePaise = addPaise(revenuePaise, amountPaise);
    } else if (amountPaise > 0) {
      expensesPaise = addPaise(expensesPaise, amountPaise);
      categories.set(category, addPaise(categories.get(category) || 0, amountPaise));
    }
  }
  if (!transactionCount) throw new InputError('No data for ' + month, 404);

  const expensesByCategory = Array.from(categories, ([category, amountPaise]) => ({ category, amountPaise }))
    .sort((a, b) => b.amountPaise - a.amountPaise);
  return {
    month, transactionCount, revenuePaise, expensesPaise,
    netProfitPaise: revenuePaise - expensesPaise,
    expensesByCategory, highestExpense: expensesByCategory[0] || null,
  };
}

module.exports = analyzeData;
