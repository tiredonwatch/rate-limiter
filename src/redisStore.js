// src/redisStore.js

const Redis = require('ioredis');

// Lua script for atomic sliding window rate limiting
// KEYS[1]: Redis key (e.g., "rate:127.0.0.1")
// ARGV[1]: Current high-precision timestamp (ms)
// ARGV[2]: Window size (ms)
// ARGV[3]: Max allowed requests in the window
const SLIDING_WINDOW_LUA = `
  local window_key = KEYS[1]
  local now = tonumber(ARGV[1])
  local window_ms = tonumber(ARGV[2])
  local max_requests = tonumber(ARGV[3])

  local clear_before = now - window_ms

  -- Remove stale request timestamps
  redis.call('ZREMRANGEBYSCORE', window_key, 0, clear_before)

  -- Get current request count in the window
  local current_requests = redis.call('ZCARD', window_key)

  if current_requests < max_requests then
    -- Use timestamp + random float to guarantee score/member uniqueness in ZSET
    local request_id = now .. math.random()
    redis.call('ZADD', window_key, now, request_id)

    -- Set TTL (seconds) to auto-expire the key after inactivity
    redis.call('EXPIRE', window_key, math.ceil(window_ms / 1000))

    return {1, max_requests - current_requests - 1} -- [Allowed, Remaining]
  else
    return {0, 0} -- [Denied, Remaining]
  end
`;

class RedisStore {
  /**
   * @param {string} redisUrl
   */
  constructor(redisUrl) {
    if (!redisUrl) {
      throw new Error('RedisStore requires a valid REDIS_URL environment variable');
    }

    this.client = new Redis(redisUrl);

    // Register custom Lua script as a command
    this.client.defineCommand('isRateLimited', {
      numberOfKeys: 1,
      lua: SLIDING_WINDOW_LUA,
    });

    this.client.on('error', (err) => {
      console.error('Redis Connection Error:', err);
    });
  }

  /**
   * Checks if a request is allowed under the sliding window rate limit.
   * @param {string} key
   * @param {number} windowMs
   * @param {number} maxRequests
   * @returns {Promise<{ allowed: boolean, remaining: number }>}
   */
  async checkLimit(key, windowMs, maxRequests) {
    const now = Date.now();
    const redisKey = `rate:${key}`;

    try {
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
      // Fail-open strategy if Redis goes down
      return { allowed: true, remaining: 0 };
    }
  }

  /**
   * Closes the active Redis connection.
   */
  async disconnect() {
    await this.client.quit();
  }
}

module.exports = RedisStore;
