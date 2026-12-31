const router = require('express').Router();
const multer = require('multer');
const parseCsv = require('../services/parseCsv');
const { datasets } = require('../services/datasets');
const analyzeData = require('../tools/analyzeData');
const generateReport = require('../tools/generateReport');
const InputError = require('../utils/inputError');

const receiveFile = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fields: 0, fileSize: 1024 * 1024 },
}).single('file');

function upload(req, res, next) {
  receiveFile(req, res, error => {
    if (!error) return next();
    if (error.code === 'LIMIT_FILE_SIZE') return next(new InputError('Maximum file size is 1 MiB', 413));
    next(new InputError('Send one CSV as multipart form field file'));
  });
}

router.post('/upload', upload, (req, res) => {
  if (!req.file || !/\.csv$/i.test(req.file.originalname)) {
    throw new InputError('Attach a .csv file in the file field');
  }
  const rows = parseCsv(req.file.buffer);
  const datasetId = datasets.save(rows);
  res.status(201).json({ datasetId, rowCount: rows.length });
});

router.post('/agent/summary', (req, res) => {
  const { datasetId, month } = req.body || {};
  const summary = analyzeData(datasets.get(datasetId), month);
  res.json({ summary, report: generateReport(summary) });
});

module.exports = router;
