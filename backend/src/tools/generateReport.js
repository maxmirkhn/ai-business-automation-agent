const inr = require('../utils/inr');

function generateReport(summary) {
  const { month, transactionCount, revenuePaise, expensesPaise, netProfitPaise,
    expensesByCategory, highestExpense } = summary;
  return [
    'Financial report — ' + (month === 'all' ? 'All time' : month),
    'Transactions: ' + transactionCount,
    'Revenue: ' + inr(revenuePaise),
    'Expenses: ' + inr(expensesPaise),
    'Net profit: ' + inr(netProfitPaise),
    'Highest expense: ' + (highestExpense ? highestExpense.category : 'None'),
    ...expensesByCategory.map(item => '  ' + item.category + ': ' + inr(item.amountPaise)),
  ].join('\n');
}

module.exports = generateReport;
