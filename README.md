# Redis-Backed Rate Limiter & Request Queue

This is a personal project that I built to learn Node.js, Redis, and backend system design concepts.

I wanted to build a production style rate limiter and traffic smoothing system. I'm really interested in production style development.

## What's in this project?
I tried to implement professional development practices and patterns here. Here are some of the decisions I made and why:

- **Atomic Sliding Window Log (Redis Lua)**: To prevent race conditions in a distributed environment where multiple server instances check rate limits concurrently, I used a Redis Lua script. This ensures the entire check-and-update transaction is atomic.
- **Traffic Smoothing Queue (In-Memory)**: Instead of immediately rejecting requests when a client hits their limit, this project places over-limit requests in a client-partitioned in-memory queue. It holds the HTTP connection open and processes them as capacity becomes available.
- **Prometheus Telemetry**: I integrated a Prometheus registry (`prom-client`) to track system performance, request metrics, and queue latencies. This exposes a `/metrics` endpoint for real-time monitoring.
- **Husky & Lint-Staged Quality Gates**: To ensure clean and uniform code before pushing to Git, I configured Husky pre-commit hooks that run ESLint and Prettier automatically on staged files.
- **Dockerized Environment**: The project is docker-compose ready. I set up a Dockerfile and docker-compose.yml to spin up the Node.js demo app and a Redis server together with proper networking.
- **Comprehensive Test Suite (Jest & Supertest)**: I wrote thorough unit and integration tests to verify the Redis store logic and Express middleware behavior using Jest and Supertest.

## Project Structure
Here's the project structure:

```
+ rate-limiter
  + demo
    - loadTest.js
    - server.js
    - test-redis.js
  + src
    - config.js
    - metrics.js
    - queue.js
    - rateLimiter.js
    - redisStore.js
  + tests
    - rateLimiter.test.js
    - redisStore.test.js
  + .husky
  - .dockerignore
  - .gitignore
  - .prettierrc
  - .eslintrc.json
  - Dockerfile
  - docker-compose.yml
  - package.json
  - package-lock.json
```

> Note: I used [Devtool Tree Structure](https://devtool.tech/en/tree) to generate this diagram as usual. 

## How to Run the Project
Make sure you have Node.js (v24 or higher) and Docker/Docker Compose installed.

1. **Spin up the stack:**
   ```bash
   docker compose up --build
   ```
   This will start both the Redis instance and the web service. The web service runs our demo Express application.

2. **Default Ports:**
   - **Express Server:** `http://localhost:3000`
   - **Redis Instance:** Local port `6380` maps to container port `6379`

3. **Metrics Endpoint:**
   Once the server is running, you can access the Prometheus metrics here:
   `http://localhost:3000/metrics`

4. **API Endpoints:**
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| GET | /api/data | Rate Limited | Mock data endpoint to test rate limiting |
| GET | /api/unlimited | Unlimited | Bypass endpoint for testing skipping logic |
| GET | /metrics | Public | Prometheus metrics scrape endpoint |

## Testing & Quality Gates
Here are the commands to run the test suites and check code style compliance:

To run the unit and integration tests (ensure Redis is running, e.g., via Docker):
```bash
npm test
```

To run the tests with code coverage reports:
```bash
npm run test:coverage
```

## Resources
Here are some resources and blogs I've been reading while learning Node.js, Redis, and rate limiting concepts:

- [Redis Developer Hub](https://redis.io/docs/) - To learn about Sorted Sets (ZSETs) and Lua scripting.
- [Node.js Official Documentation](https://nodejs.org/) - For understanding Event Loops and standard libraries.
- [Express.js Guides](https://expressjs.com/) - To understand middleware concepts.
- [Prometheus Docs](https://prometheus.io/docs/introduction/overview/) - To understand telemetry and metric types.
- [Jest Documentation](https://jestjs.io/) - For testing patterns and syntax.

**Thanks for reading!**
