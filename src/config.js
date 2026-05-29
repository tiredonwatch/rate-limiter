// src/config.js

/**
 * Validates the developer's configuration object and blends it with sensible defaults.
 * @param {Object} config - The custom configuration options passed by the user.
 * @returns {Object} A fully validated configuration object.
 */
function validateConfig(config = {}) {
  const defaults = {
    windowMs: 60000, // 1-minute rolling window
    maxRequests: 100, // Max requests permitted per window
    queueSize: 50, // Max requests allowed to wait in line
    queueTimeout: 5000, // Max wait time in queue (5 seconds)
    keyGenerator: (req) => req.ip || req.headers['x-forwarded-for'], // Default to client IP
    skip: () => false, // Function to bypass rate limiting entirely
    onRejected: (req, res) => {
      res.status(429).json({
        error: 'Too Many Requests',
        message: 'Rate limit exceeded. Your request has been dropped.',
        retryAfter: Math.ceil(60000 / 1000),
      });
    },
  };

  // Merge defaults with custom user values
  const merged = { ...defaults, ...config };

  // Strict boundary assertions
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
