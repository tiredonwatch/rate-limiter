// src/queue.js

class RequestQueue {
  /**
   * Initializes our multi-client queue processor.
   * @param {Object} store - An instance of our RedisStore to check capacity.
   * @param {Object} options - Configuration parameters for sizes and timeouts.
   */
  constructor(store, options = {}) {
    this.store = store;

    // Fall back to safe defaults if options are missing
    this.queueSize = options.queueSize || 50;
    this.queueTimeout = options.queueTimeout || 5000;

    // Internal data structure: Maps client keys to arrays of waiting requests
    // Structure: { "127.0.0.1": [ { req, res, next, timestamp }, ... ] }
    this.queues = new Map();

    // Kick off our automated background queue processing loop (ticks every 100ms)
    this.processorId = setInterval(() => this.processQueues(), 100);
  }

  /**
   * Adds an incoming over-limit request to the client's queue if space permits.
   * @param {string} key - Identifier for the client (e.g., IP).
   * @param {Object} req - Express request object.
   * @param {Object} res - Express response object.
   * @param {Function} next - Express next middleware function.
   * @param {Function} onRejected - Middleware configuration logic for handling 429 errors.
   * @returns {boolean} True if successfully queued; False if rejected immediately due to line fullness.
   */
  enqueue(key, req, res, next, onRejected) {
    if (!this.queues.has(key)) {
      this.queues.set(key, []);
    }

    const clientQueue = this.queues.get(key);

    // Enforce the maximum capacity boundary
    if (clientQueue.length >= this.queueSize) {
      return false;
    }

    // Append the request data structure with a high-precision birth timestamp
    clientQueue.push({
      req,
      res,
      next,
      onRejected,
      timestamp: Date.now(),
    });

    return true;
  }

  /**
   * Background processor loop that shifts and resolves queued items or discards expired items.
   */
  async processQueues() {
    const now = Date.now();

    // Iterate through all active client queues currently inside memory
    for (const [key, clientQueue] of this.queues.entries()) {
      // Clean up empty queue mappings from our map to preserve memory space
      if (clientQueue.length === 0) {
        this.queues.delete(key);
        continue;
      }

      // Read the very first request waiting in line
      const item = clientQueue[0];

      // Check for Timeout: Has this item been waiting longer than our configured limits?
      if (now - item.timestamp > this.queueTimeout) {
        clientQueue.shift(); // Remove from queue
        item.onRejected(item.req, item.res); // Execute the custom rejection failure handler
        continue;
      }

      // Check Capacity: Reach out to Redis to see if the sliding window has cleared up any slots
      try {
        // Look up configurations from the application properties attached to the request
        const config = item.req.rateLimiterConfig;

        const { allowed } = await this.store.checkLimit(key, config.windowMs, config.maxRequests);

        if (allowed) {
          // Capacity freed up! Pull the request cleanly out of the line queue
          clientQueue.shift();

          // Let the request proceed safely into the controller endpoint handler
          item.next();
        }
      } catch (err) {
        console.error(`Queue processing failure encountered for client ${key}:`, err);
      }
    }
  }

  /**
   * Utility helper to extract the exact real-time depth size for metrics collection.
   * @returns {number} The aggregate sum total of all requests currently waiting across all clients.
   */
  getGlobalDepth() {
    let total = 0;
    for (const clientQueue of this.queues.values()) {
      total += clientQueue.length;
    }
    return total;
  }

  /**
   * Cleans up running background timers securely to ensure tests finish with an empty task loop.
   */
  shutdown() {
    clearInterval(this.processorId);
  }
}

module.exports = RequestQueue;
