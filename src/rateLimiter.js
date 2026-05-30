// src/rateLimiter.js

const RedisStore = require('./redisStore');
const RequestQueue = require('./queue');
const metrics = require('./metrics');
const { validateConfig } = require('./config');

// Keep references at the module level for testing teardowns
let activeStore = null;
let activeQueue = null;

/**
 * Higher-order function that initializes the rate limiter middleware infrastructure.
 * @param {Object} options - Custom configuration parameters.
 * @returns {Function} Express middleware function: (req, res, next)
 */
function createRateLimiter(options = {}) {
  const config = validateConfig(options);

  // Instantiate and store references locally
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
      console.error('Critical internal rate limiter middleware error encountered:', err);
      return next();
    }
  };
}

/**
 * Cleanly terminates open database networks and interval tasks.
 */
async function teardown() {
  if (activeQueue) {
    activeQueue.shutdown();
  }
  if (activeStore) {
    await activeStore.disconnect();
  }
}

// Export both the creator function and the teardown processor
module.exports = {
  createRateLimiter,
  teardown,
};
