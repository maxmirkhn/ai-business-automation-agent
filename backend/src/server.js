const express = require('express');
const cors = require('cors');
const path = require('node:path');
const health = require('./routes/health');
const transactions = require('./routes/transactions');
const agent = require('./routes/agent');
const InputError = require('./utils/inputError');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });

const app = express();

const origin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d{1,5}$/.test(origin)) {
  throw new Error('CLIENT_ORIGIN must be a local URL such as http://localhost:5173');
}

app.use(cors({ origin: [origin] }));
app.use(express.json({ limit: '100kb' }));
app.use('/api', health);
app.use('/api', transactions);
app.use('/api', agent);

app.get('/', (req, res) => {
  res.json({ message: 'Business Automation Agent is running' });
});

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

app.use((err, req, res, next) => {
  if (err instanceof InputError) {
    return res.status(err.status).json({ error: err.message });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON' });
  }
  if (err.status === 413) {
    return res.status(413).json({ error: 'Request body too large' });
  }
  if (err.status === 415) {
    return res.status(415).json({ error: 'Unsupported encoding' });
  }
  res.status(500).json({ error: 'Internal server error' });
});

if (require.main === module) {
  const port = Number(process.env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer from 1 to 65535');
  }
  app.listen(port, '127.0.0.1', (error) => {
    if (error) throw error;
    console.log(`Server running at http://localhost:${port}`);
  });
}

module.exports = app;
