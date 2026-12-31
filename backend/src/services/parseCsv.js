const { parse, CsvError } = require('csv-parse/sync');
const InputError = require('../utils/inputError');

const required = ['date', 'type', 'category', 'amount'];
const maxRows = 10000;

function parseTransaction([date, type, category, amount], index) {
  const row = 'Record ' + (index + 2) + ': ';
  const day = new Date(date + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000') ||
      isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== date) {
    throw new InputError(row + 'Use a valid date in YYYY-MM-DD format');
  }
  if (type !== 'revenue' && type !== 'expense') {
    throw new InputError(row + 'Type must be revenue or expense');
  }
  if (!category || category.length > 100 || /[\x00-\x1f\x7f]/.test(category)) {
    throw new InputError(row + 'Category must contain 1–100 printable characters');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(amount)) {
    throw new InputError(row + 'Use a nonnegative INR amount with up to two decimal places');
  }
  const [rupees, fraction = ''] = amount.split('.');
  const amountPaise = Number(rupees + fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(amountPaise)) {
    throw new InputError(row + 'Amount exceeds the safe integer range in paise');
  }
  return { date, type, category, amountPaise };
}

function parseCsv(buffer) {
  let records;
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    // Read one extra transaction to detect overflow without parsing the entire file.
    records = parse(text, { skip_empty_lines: true, trim: true, to: maxRows + 2 });
  } catch (error) {
    if (error.code === 'ERR_ENCODING_INVALID_ENCODED_DATA') {
      throw new InputError('Save the CSV as UTF-8');
    }
    if (error instanceof CsvError) {
      throw new InputError('Malformed CSV near line ' + error.lines + '. Check quotes and column counts');
    }
    throw error;
  }
  if (records.length < 2) throw new InputError('Include a header and at least one transaction');
  if (records.length > maxRows + 1) throw new InputError('Maximum 10000 transactions', 413);
  const headers = records.shift();
  const positions = required.map(name => headers.indexOf(name));
  if (positions.includes(-1) || headers.includes('') || new Set(headers).size !== headers.length) {
    throw new InputError('Use unique headers including date,type,category,amount');
  }
  return records.map((fields, index) =>
    parseTransaction(positions.map(i => fields[i].trim()), index));
}

module.exports = parseCsv;
