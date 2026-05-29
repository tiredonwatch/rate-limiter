// src/index.js

const rateLimiter = require('./rateLimiter');
const { registry } = require('./metrics');

// Export the middleware orchestrator and the Prometheus registry interface
module.exports = {
  rateLimiter,
  metricsRegistry: registry,
};
