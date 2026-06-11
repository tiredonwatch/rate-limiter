// src/queue.js

class RequestQueue {
  /**
   * @param {Object} store - RedisStore instance
   * @param {Object} options - Queue configuration options
   */
  constructor(store, options = {}) {
    this.store = store;
    this.queueSize = options.queueSize || 50;
    this.queueTimeout = options.queueTimeout || 5000;

    // Maps client keys to arrays of waiting requests
    // Structure: { [clientKey]: [ { req, res, next, onRejected, timestamp }, ... ] }
    this.queues = new Map();

    // Background interval to process queues periodically
    this.processorId = setInterval(() => this.processQueues(), 100);
  }

  /**
   * Adds a request to the client's queue if space permits.
   * @param {string} key - Client identifier
   * @param {Object} req - Express request
   * @param {Object} res - Express response
   * @param {Function} next - Express next middleware function
   * @param {Function} onRejected - Failure callback
   * @returns {boolean} True if queued, false if queue is full
   */
  enqueue(key, req, res, next, onRejected) {
    if (!this.queues.has(key)) {
      this.queues.set(key, []);
    }

    const clientQueue = this.queues.get(key);

    if (clientQueue.length >= this.queueSize) {
      return false;
    }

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
   * Process all queues: drains eligible requests and drops expired ones.
   */
  async processQueues() {
    const now = Date.now();

    for (const [key, clientQueue] of this.queues.entries()) {
      if (clientQueue.length === 0) {
        this.queues.delete(key);
        continue;
      }

      const item = clientQueue[0];

      // Drop expired requests
      if (now - item.timestamp > this.queueTimeout) {
        clientQueue.shift();
        item.onRejected(item.req, item.res);
        continue;
      }

      // Check if sliding window has capacity in Redis
      try {
        const config = item.req.rateLimiterConfig;
        const { allowed } = await this.store.checkLimit(key, config.windowMs, config.maxRequests);

        if (allowed) {
          clientQueue.shift();
          item.next();
        }
      } catch (err) {
        console.error(`Queue processing error for client ${key}:`, err);
      }
    }
  }

  /**
   * Returns total number of queued requests across all clients.
   * @returns {number}
   */
  getGlobalDepth() {
    let total = 0;
    for (const clientQueue of this.queues.values()) {
      total += clientQueue.length;
    }
    return total;
  }

  /**
   * Clean up background processor interval.
   */
  shutdown() {
    clearInterval(this.processorId);
  }
}

module.exports = RequestQueue;
