require('dotenv').config();

const express = require('express');
const { rateLimiter, metricsRegistry } = require('../src/index');

const app = express();
const PORT = process.env.PORT || 3000;

const strictRateLimiter = rateLimiter({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 60000,
  maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 10,
  queueSize: parseInt(process.env.QUEUE_SIZE) || 5,
  queueTimeout: parseInt(process.env.QUEUE_TIMEOUT_MS) || 3000,
});

app.get('/metrics', async (req, res) => {
  try {
    res.set('Content-Type', metricsRegistry.contentType);
    res.send(await metricsRegistry.metrics());
  } catch (err) {
    console.error('Failed to aggregate metrics payload:', err);
    res.status(500).send(err.message);
  }
});

app.get('/api/data', strictRateLimiter, (req, res) => {
  res.json({
    status: 'success',
    data: 'This is protected data. You accessed it within your rate limits!',
  });
});

app.get('/api/unlimited', rateLimiter({ skip: () => true }), (req, res) => {
  res.json({
    status: 'success',
    data: 'This endpoint completely bypasses checking configurations!',
  });
});

const server = app.listen(PORT, () => {
  console.log(`Demo application listening on port ${PORT}`);
});

module.exports = server;
