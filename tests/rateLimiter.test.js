// tests/rateLimiter.test.js

const express = require('express');
const request = require('supertest');
const { rateLimiter, teardownRateLimiter, metricsRegistry } = require('../src/index');

describe('Rate Limiter Express Middleware Pipeline', () => {
  let app;
  let middleware;

  beforeAll(() => {
    process.env.REDIS_URL = 'redis://localhost:6380';
    app = express();

    middleware = rateLimiter({
      windowMs: 10000,
      maxRequests: 2,
      queueSize: 1,
      queueTimeout: 1000,
    });

    app.get('/test', middleware, (req, res) => {
      res.status(200).json({ success: true });
    });
  });

  afterAll(async () => {
    metricsRegistry.clear();
    // Safely stop background intervals and disconnect the TCP network sockets
    await teardownRateLimiter();
  });

  test('should pass requests successfully when within limits', async () => {
    const response = await request(app).get('/test');
    expect(response.statusCode).toBe(200);
    expect(response.body.success).toBe(true);
  });
});
