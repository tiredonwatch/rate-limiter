// src/metrics.js

const client = require('prom-client');

// Use custom private registry to prevent metrics collision with host application
const registry = new client.Registry();

const requestsTotal = new client.Counter({
  name: 'rate_limiter_requests_total',
  help: 'Total number of requests intercepted by the rate limiter middleware',
  labelNames: ['client_key'],
  registers: [registry],
});

const requestsAllowed = new client.Counter({
  name: 'rate_limiter_requests_allowed',
  help: 'Total number of requests allowed through without delay',
  labelNames: ['client_key'],
  registers: [registry],
});

const requestsQueued = new client.Counter({
  name: 'rate_limiter_requests_queued',
  help: 'Total number of requests redirected into the smoothing queue',
  labelNames: ['client_key'],
  registers: [registry],
});

const requestsRejected = new client.Counter({
  name: 'rate_limiter_requests_rejected',
  help: 'Total number of requests explicitly rejected with a 429 status code',
  labelNames: ['client_key'],
  registers: [registry],
});

const queueDepth = new client.Gauge({
  name: 'rate_limiter_queue_depth',
  help: 'Current real-time number of requests waiting inside the queue memory',
  registers: [registry],
});

const queueDuration = new client.Histogram({
  name: 'rate_limiter_request_duration_ms',
  help: 'Statistical distribution of time spent by requests waiting inside the queue',
  buckets: [50, 100, 250, 500, 1000, 2500, 5000],
  registers: [registry],
});

/**
 * Helper wrappers for metrics operations
 */
module.exports = {
  registry,

  incrementTotal: (key) => requestsTotal.inc({ client_key: key }),
  incrementAllowed: (key) => requestsAllowed.inc({ client_key: key }),
  incrementQueued: (key) => requestsQueued.inc({ client_key: key }),
  incrementRejected: (key) => requestsRejected.inc({ client_key: key }),

  setQueueDepth: (amount) => queueDepth.set(amount),
  observeQueueDuration: (ms) => queueDuration.observe(ms),
};
