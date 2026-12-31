const { randomUUID } = require('node:crypto');
const InputError = require('../utils/inputError');

function createStore({ ttl = 30 * 60 * 1000, capacity = 10, now = () => Date.now() } = {}) {
  const datasets = new Map();

  function purge() {
    const time = now();
    for (const [id, entry] of datasets) {
      if (entry.expires <= time) datasets.delete(id);
    }
  }

  function save(rows) {
    purge();
    if (datasets.size >= capacity) {
      throw new InputError('Dataset storage full. Retry after a dataset expires', 503);
    }
    const id = randomUUID();
    datasets.set(id, { rows, expires: now() + ttl });
    return id;
  }

  function get(id) {
    purge();
    if (typeof id !== 'string' || !id.trim()) throw new InputError('Provide a datasetId');
    if (!datasets.has(id)) throw new InputError('Dataset missing or expired. Upload again', 404);
    return datasets.get(id).rows;
  }

  return { save, get, purge };
}

const datasets = createStore();
setInterval(datasets.purge, 60000).unref();
module.exports = { datasets, createStore };
