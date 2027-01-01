const { readFileSync } = require('node:fs');
const path = require('node:path');
const parseCsv = require('../src/services/parseCsv');
const { askAgent, providerConfig } = require('../src/services/aiService');
const InputError = require('../src/utils/inputError');

async function checkAI(live, log = console.log) {
  const { provider, model } = providerConfig();
  log('Provider: ' + provider + ' / ' + model);
  if (provider === 'gemini') log('Use a Free tier project with billing disabled. This check cannot verify billing.');
  if (provider === 'openai') log('OpenAI requests may be billable.');
  if (!live) {
    log('Configuration present. Dashboard AI is ' +
      (process.env.LLM_ENABLED === 'true' ? 'enabled' : 'disabled') +
      '. No provider requests made. Access remains unverified.');
    return;
  }

  // The explicit --live flag enables only this isolated test process.
  const previous = process.env.LLM_ENABLED;
  process.env.LLM_ENABLED = 'true';
  try {
    const rows = parseCsv(readFileSync(path.join(__dirname, '../../sample.csv')));
    for (const [question, expected] of [
      ['What was the profit in December 2026?', 'analyzeData'],
      ['Generate a December 2026 report', 'generateReport'],
    ]) {
      const { tool, summary, report, answer } = await askAgent(rows, question);
      if (tool !== expected || summary.month !== '2026-12' || summary.netProfitPaise !== 33000000) {
        throw new InputError('Unexpected tool, period or computed profit for ' + expected);
      }
      if (expected === 'generateReport' && !report?.includes('₹3,30,000.00')) {
        throw new InputError('Generated report did not contain the expected profit');
      }
      log(tool + ' passed for December 2026. JavaScript profit ₹3,30,000.00.');
      log('Model explanation for review: ' + JSON.stringify(answer));
    }
  } finally {
    if (previous === undefined) delete process.env.LLM_ENABLED;
    else process.env.LLM_ENABLED = previous;
  }
}

if (require.main === module) {
  require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
  checkAI(process.argv[2] === '--live').catch(error => {
    console.error(error instanceof InputError ? error.message : 'AI check failed. Check the local sample and configuration.');
    process.exitCode = 1;
  });
}

module.exports = checkAI;
