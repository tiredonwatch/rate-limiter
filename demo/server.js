// demo/server.js

// Load environment variables immediately on startup
require('dotenv').config();

const express = require('express');
const { rateLimiter, metricsRegistry } = require('../src/index');

const app = express();
const PORT = process.env.PORT || 3000;

// 1. Instantiate the rate limiter middleware with strict limits for the demo
const strictRateLimiter = rateLimiter({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 60000,
  maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 10, // Small limit to make it easy to trigger queuing
  queueSize: parseInt(process.env.QUEUE_SIZE) || 5, // Max requests to hold in line
  queueTimeout: parseInt(process.env.QUEUE_TIMEOUT_MS) || 3000, // 3 seconds max wait time
});

// 2. Metrics Exposure Route
// Prometheus scrapers hit this endpoint to read system throughput data
app.get('/metrics', async (req, res) => {
  try {
    res.set('Content-Type', metricsRegistry.contentType);
    const metricsData = await metricsRegistry.metrics();
    res.send(metricsData);
  } catch (err) {
    console.error('Failed to aggregate metrics payload:', err);
    res.status(500).send(err.message);
  }
});

// 3. Simulated API Endpoint (Protected)
app.get('/api/data', strictRateLimiter, (req, res) => {
  res.json({
    status: 'success',
    data: 'This is protected data. You accessed it within your rate limits!',
  });
});

// 4. Simulated API Endpoint (Bypassed)
// Demonstrates how the middleware's 'skip' function can open unmonitored backdoors
app.get('/api/unlimited', rateLimiter({ skip: () => true }), (req, res) => {
  res.json({
    status: 'success',
    data: 'This endpoint completely bypasses checking configurations!',
  });
});

// Start our web server listening for traffic
const server = app.listen(PORT, () => {
  // Structured logging to maintain compliance with console rule boundaries
  console.error(`Demo application successfully booted and listening on port ${PORT}`);
});

module.exports = server;
