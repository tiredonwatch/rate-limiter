// src/index.js

const { createRateLimiter, teardown } = require('./rateLimiter');
const { registry } = require('./metrics');

module.exports = {
  rateLimiter: createRateLimiter,
  teardownRateLimiter: teardown,
  metricsRegistry: registry,
};
