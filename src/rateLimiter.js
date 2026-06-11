// src/rateLimiter.js

const RedisStore = require('./redisStore');
const RequestQueue = require('./queue');
const metrics = require('./metrics');
const { validateConfig } = require('./config');

// References stored at module level for teardown / cleanup in testing
let activeStore = null;
let activeQueue = null;

/**
 * Initializes and returns the rate limiter middleware.
 * @param {Object} options - Custom configuration parameters
 * @returns {Function} Express middleware
 */
function createRateLimiter(options = {}) {
  const config = validateConfig(options);

  activeStore = new RedisStore(process.env.REDIS_URL);
  activeQueue = new RequestQueue(activeStore, {
    queueSize: config.queueSize,
    queueTimeout: config.queueTimeout,
  });

  return async function rateLimiterMiddleware(req, res, next) {
    if (config.skip(req)) {
      return next();
    }

    const clientKey = config.keyGenerator(req);
    req.rateLimiterConfig = config;
    metrics.incrementTotal(clientKey);

    try {
      const { allowed } = await activeStore.checkLimit(
        clientKey,
        config.windowMs,
        config.maxRequests
      );

      if (allowed) {
        metrics.incrementAllowed(clientKey);
        return next();
      }

      const startTime = Date.now();

      // Attempt to queue the request
      const queuedSuccessfully = activeQueue.enqueue(
        clientKey,
        req,
        res,
        () => {
          metrics.observeQueueDuration(Date.now() - startTime);
          metrics.incrementAllowed(clientKey);
          metrics.setQueueDepth(activeQueue.getGlobalDepth());
          next();
        },
        () => {
          metrics.observeQueueDuration(Date.now() - startTime);
          metrics.incrementRejected(clientKey);
          metrics.setQueueDepth(activeQueue.getGlobalDepth());
          config.onRejected(req, res);
        }
      );

      if (queuedSuccessfully) {
        metrics.incrementQueued(clientKey);
        metrics.setQueueDepth(activeQueue.getGlobalDepth());
        return;
      }

      metrics.incrementRejected(clientKey);
      return config.onRejected(req, res);
    } catch (err) {
      console.error('Rate limiter internal middleware error:', err);
      return next(); // Fail-open on internal errors
    }
  };
}

/**
 * Clean up connections and intervals.
 */
async function teardown() {
  if (activeQueue) {
    activeQueue.shutdown();
  }
  if (activeStore) {
    await activeStore.disconnect();
  }
}

module.exports = {
  createRateLimiter,
  teardown,
};
