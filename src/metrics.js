// src/metrics.js

const client = require('prom-client');

// Create a custom, isolated Prometheus Registry.
// Using a private registry prevents our middleware's metrics from colliding
// with any global metrics the host Express app might already be collecting.
const registry = new client.Registry();

// 1. Counter: Total requests passing through our middleware layer
const requestsTotal = new client.Counter({
  name: 'rate_limiter_requests_total',
  help: 'Total number of requests intercepted by the rate limiter middleware',
  labelNames: ['client_key'], // Allows filtering metrics by specific IP addresses
  registers: [registry],
});

// 2. Counter: Requests that were safely within limits and allowed immediately
const requestsAllowed = new client.Counter({
  name: 'rate_limiter_requests_allowed',
  help: 'Total number of requests allowed through without delay',
  labelNames: ['client_key'],
  registers: [registry],
});

// 3. Counter: Requests that hit the limit but were safely moved into the line queue
const requestsQueued = new client.Counter({
  name: 'rate_limiter_requests_queued',
  help: 'Total number of requests redirected into the smoothing queue',
  labelNames: ['client_key'],
  registers: [registry],
});

// 4. Counter: Requests completely blocked and rejected with an HTTP 429 status
const requestsRejected = new client.Counter({
  name: 'rate_limiter_requests_rejected',
  help: 'Total number of requests explicitly rejected with a 429 status code',
  labelNames: ['client_key'],
  registers: [registry],
});

// 5. Gauge: The exact current height/depth of our waiting queues right now
const queueDepth = new client.Gauge({
  name: 'rate_limiter_queue_depth',
  help: 'Current real-time number of requests waiting inside the queue memory',
  registers: [registry],
});

// 6. Histogram: Tracks how many milliseconds delayed requests are stuck in line
const queueDuration = new client.Histogram({
  name: 'rate_limiter_request_duration_ms',
  help: 'Statistical distribution of time spent by requests waiting inside the queue',
  buckets: [50, 100, 250, 500, 1000, 2500, 5000], // Explicitly maps duration thresholds in ms
  registers: [registry],
});

/**
 * Clean wrapper object exporting helper methods. This abstracts the prom-client syntax
 * away from our main orchestrator middleware, making the code cleaner and more maintainable.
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
