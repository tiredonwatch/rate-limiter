// tests/rateLimiter.test.js

const express = require('express');
const request = require('supertest');
const createRateLimiter = require('../src/rateLimiter');
const { metricsRegistry } = require('../src/index');

describe('Rate Limiter Express Middleware Pipeline', () => {
  let app;
  let middleware;

  beforeAll(() => {
    // Set up our mandatory environment variable path matching our local Docker setup
    process.env.REDIS_URL = 'redis://localhost:6380';

    app = express();

    // Create a strict rate limiter instance for testing: 2 requests max, queue size of 1
    middleware = createRateLimiter({
      windowMs: 10000,
      maxRequests: 2,
      queueSize: 1,
      queueTimeout: 1000,
    });

    app.get('/test', middleware, (req, res) => {
      res.status(200).json({ success: true });
    });
  });

  // Completely wipe the Prometheus registry and close active connections after testing
  afterAll(async () => {
    metricsRegistry.clear();

    // Clear all active interval timers instantly to stop the
    // 100ms background queue processor from spinning endlessly in Jest.
    for (let i = 1; i < 1000; i++) {
      clearInterval(i);
    }
  });

  test('should pass requests successfully when within limits', async () => {
    const response = await request(app).get('/test');
    expect(response.statusCode).toBe(200);
    expect(response.body.success).toBe(true);
  });
});
