// src/rateLimiter.js

const RedisStore = require('./redisStore');
const RequestQueue = require('./queue');
const metrics = require('./metrics');
const { validateConfig } = require('./config');

/**
 * Higher-order function that initializes the rate limiter middleware infrastructure.
 * @param {Object} options - Custom configuration parameters.
 * @returns {Function} Express middleware function: (req, res, next)
 */
function createRateLimiter(options = {}) {
  // 1. Validate incoming options against our schema boundaries
  const config = validateConfig(options);

  // 2. Instantiate our RedisStore and RequestQueue engines
  // In a real application environment, REDIS_URL will come straight from process.env
  const store = new RedisStore(process.env.REDIS_URL);
  const queue = new RequestQueue(store, {
    queueSize: config.queueSize,
    queueTimeout: config.queueTimeout,
  });

  // 3. Return the actual Express middleware handler
  return async function rateLimiterMiddleware(req, res, next) {
    // Check if this request is flagged to bypass tracking entirely
    if (config.skip(req)) {
      return next();
    }

    // Generate the unique fingerprint key for the client (typically their IP)
    const clientKey = config.keyGenerator(req);

    // Enrich the request object so our background queue processor can view these limits
    req.rateLimiterConfig = config;

    // Track total incoming telemetry throughput
    metrics.incrementTotal(clientKey);

    try {
      // Direct transactional read/write from Redis via our atomic Lua script
      const { allowed } = await store.checkLimit(clientKey, config.windowMs, config.maxRequests);

      if (allowed) {
        metrics.incrementAllowed(clientKey);
        return next();
      }

      // --- IF UNDER CAPACITY CAP: ATTEMPT TO SMOOTH TRAFFIC VIA THE QUEUE ---
      const startTime = Date.now();

      const queuedSuccessfully = queue.enqueue(
        clientKey,
        req,
        res,
        () => {
          // Callback executed when the request successfully leaves the queue
          metrics.observeQueueDuration(Date.now() - startTime);
          metrics.incrementAllowed(clientKey);
          metrics.setQueueDepth(queue.getGlobalDepth());
          next();
        },
        () => {
          // Callback executed if the request times out while waiting inside the queue
          metrics.observeQueueDuration(Date.now() - startTime);
          metrics.incrementRejected(clientKey);
          metrics.setQueueDepth(queue.getGlobalDepth());
          config.onRejected(req, res);
        }
      );

      if (queuedSuccessfully) {
        metrics.incrementQueued(clientKey);
        metrics.setQueueDepth(queue.getGlobalDepth());
        // We return early here WITHOUT calling next() or res.send().
        // This intentionally pauses the HTTP request connection hanging in memory.
        return;
      }

      // --- IF QUEUE IS FULL: REJECT IMMEDIATELY ---
      metrics.incrementRejected(clientKey);
      return config.onRejected(req, res);
    } catch (err) {
      console.error('Critical internal rate limiter middleware error encountered:', err);
      // Fail-Open safety: Never crash your user-facing production API because of middleware failure.
      return next();
    }
  };
}

module.exports = createRateLimiter;
