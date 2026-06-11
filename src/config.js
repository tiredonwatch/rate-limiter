// src/config.js

/**
 * Validates the configuration object and merges it with defaults.
 * @param {Object} config - Configuration options
 * @returns {Object} Validated configuration
 */
function validateConfig(config = {}) {
  const defaults = {
    windowMs: 60000, // Sliding window size (ms)
    maxRequests: 100, // Max requests per window
    queueSize: 50, // Max queue size
    queueTimeout: 5000, // Max queue wait time (ms)
    keyGenerator: (req) => req.ip || req.headers['x-forwarded-for'], // Default client key generator
    skip: () => false, // Bypass rate limiting if returns true
    onRejected: (req, res) => {
      res.status(429).json({
        error: 'Too Many Requests',
        message: 'Rate limit exceeded. Your request has been dropped.',
        retryAfter: Math.ceil(60000 / 1000),
      });
    },
  };

  const merged = { ...defaults, ...config };

  // Validation
  if (typeof merged.windowMs !== 'number' || merged.windowMs <= 0) {
    throw new Error('Rate Limiter Config Error: windowMs must be a positive number.');
  }
  if (typeof merged.maxRequests !== 'number' || merged.maxRequests <= 0) {
    throw new Error('Rate Limiter Config Error: maxRequests must be a positive number.');
  }
  if (typeof merged.queueSize !== 'number' || merged.queueSize < 0) {
    throw new Error('Rate Limiter Config Error: queueSize cannot be negative.');
  }
  if (typeof merged.queueTimeout !== 'number' || merged.queueTimeout <= 0) {
    throw new Error('Rate Limiter Config Error: queueTimeout must be a positive number.');
  }
  if (typeof merged.keyGenerator !== 'function') {
    throw new Error('Rate Limiter Config Error: keyGenerator must be an executable function.');
  }
  if (typeof merged.skip !== 'function') {
    throw new Error('Rate Limiter Config Error: skip must be an executable function.');
  }
  if (typeof merged.onRejected !== 'function') {
    throw new Error('Rate Limiter Config Error: onRejected must be an executable function.');
  }

  return merged;
}

module.exports = { validateConfig };
