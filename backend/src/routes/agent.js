const router = require('express').Router();
const { datasets } = require('../services/datasets');
const { askAgent } = require('../services/aiService');
const InputError = require('../utils/inputError');

router.post('/agent', async (req, res) => {
  const { datasetId, question } = req.body || {};
  if (typeof question !== 'string' || !question.trim() || question.length > 1000) {
    throw new InputError('Enter a question of 1–1000 characters');
  }
  const rows = datasets.get(datasetId);
  res.json(await askAgent(rows, question.trim()));
});

module.exports = router;
