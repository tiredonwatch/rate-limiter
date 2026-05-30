// tests/redisStore.test.js

const RedisStore = require('../src/redisStore');

describe('RedisStore Sliding Window Core Logic', () => {
  let store;
  const testKey = 'test-user-client';

  // Boot up a clean connection to our Docker Redis instance before running tests
  beforeAll(() => {
    store = new RedisStore('redis://localhost:6380');
  });

  // Wipe our test data out of Redis and disconnect after tests complete
  afterAll(async () => {
    await store.client.del(`rate:${testKey}`);
    await store.disconnect();
  });

  test('should allow individual requests under the threshold limit', async () => {
    const res = await store.checkLimit(testKey, 60000, 5);
    expect(res.allowed).toBe(true);
    expect(res.remaining).toBe(4);
  });

  test('should block subsequent requests once the threshold ceiling is hit', async () => {
    // We already fired 1 request. Let's fire 4 more to completely fill our limit of 5.
    await store.checkLimit(testKey, 60000, 5); // 2nd
    await store.checkLimit(testKey, 60000, 5); // 3rd
    await store.checkLimit(testKey, 60000, 5); // 4th
    const fifthReq = await store.checkLimit(testKey, 60000, 5); // 5th

    expect(fifthReq.allowed).toBe(true);
    expect(fifthReq.remaining).toBe(0);

    // This 6th request should be explicitly blocked!
    const sixthReq = await store.checkLimit(testKey, 60000, 5);
    expect(sixthReq.allowed).toBe(false);
    expect(sixthReq.remaining).toBe(0);
  });
});
