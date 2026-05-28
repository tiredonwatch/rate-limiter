// src/redisStore.js

const Redis = require('ioredis');

// Define our atomic sliding window logic using a Redis Lua script.
// KEYS[1]: The unique rate limit key for this client (e.g., "rate:127.0.0.1")
// ARGV[1]: Current high-precision millisecond timestamp
// ARGV[2]: The rolling window duration in milliseconds (e.g., 60000)
// ARGV[3]: Max allowed requests inside that window (e.g., 100)
const SLIDING_WINDOW_LUA = `
  local window_key = KEYS[1]
  local now = tonumber(ARGV[1])
  local window_ms = tonumber(ARGV[2])
  local max_requests = tonumber(ARGV[3])

  local clear_before = now - window_ms

  -- Step 1: Remove requests that fell outside our current rolling window
  redis.call('ZREMRANGEBYSCORE', window_key, 0, clear_before)

  -- Step 2: Retrieve the total number of requests remaining inside this window
  local current_requests = redis.call('ZCARD', window_key)

  -- Step 3: Check if the client has exceeded their limit
  if current_requests < max_requests then
    -- We use 'now' combined with a random number to guarantee uniqueness in the set
    local request_id = now .. math.random()
    redis.call('ZADD', window_key, now, request_id)

    -- Step 4: Set an expiry time on the key (converted to seconds) for automatic cleanup
    redis.call('EXPIRE', window_key, math.ceil(window_ms / 1000))

    return {1, max_requests - current_requests - 1} -- [Allowed = true, Remaining slots]
  else
    return {0, 0} -- [Allowed = false, Remaining slots = 0]
  end
`;

class RedisStore {
  /**
   * Initializes the Redis client connection and registers our custom Lua command.
   * @param {string} redisUrl - The fully qualified connection string for Redis.
   */
  constructor(redisUrl) {
    if (!redisUrl) {
      throw new Error('RedisStore requires a valid REDIS_URL environment variable');
    }

    // Initialize the high-performance ioredis client
    this.client = new Redis(redisUrl);

    // Register our Lua script inside ioredis as a native, optimized method
    this.client.defineCommand('isRateLimited', {
      numberOfKeys: 1,
      lua: SLIDING_WINDOW_LUA,
    });

    // Handle connection error states safely to prevent application crashes
    this.client.on('error', (err) => {
      console.error('Redis Connection Error:', err);
    });
  }

  /**
   * Checks if a specific client has crossed their sliding window constraint.
   * @param {string} key - The identifier for the client (e.g., their IP address).
   * @param {number} windowMs - The size of the sliding window in milliseconds.
   * @param {number} maxRequests - The maximum allowed requests inside the window.
   * @returns {Promise<{ allowed: boolean, remaining: number }>}
   */
  async checkLimit(key, windowMs, maxRequests) {
    const now = Date.now();
    const redisKey = `rate:${key}`;

    try {
      // Execute the atomic Lua script registered earlier
      const [allowed, remaining] = await this.client.isRateLimited(
        redisKey,
        now,
        windowMs,
        maxRequests
      );

      return {
        allowed: allowed === 1,
        remaining: remaining,
      };
    } catch (err) {
      console.error('Failed to execute rate limit verification in Redis:', err);
      // Fail-open strategy: If Redis fails, allow the request but log the incident
      return { allowed: true, remaining: 0 };
    }
  }

  /**
   * Closes the active Redis connection cleanly (vital for our unit test runners).
   */
  async disconnect() {
    await this.client.quit();
  }
}

module.exports = RedisStore;
