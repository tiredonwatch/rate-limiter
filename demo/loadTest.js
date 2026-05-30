// demo/loadTest.js

const http = require('http');

/**
 * Helper utility that fires an isolated HTTP GET request to our server.
 * @returns {Promise<number>} Resolves with the HTTP status code returned by the server.
 */
function fireRequest() {
  return new Promise((resolve) => {
    http.get('http://localhost:3000/api/data', (res) => {
      // Consume the response data stream fully to free up network sockets
      res.on('data', () => {});
      res.on('end', () => resolve(res.statusCode));
    });
  });
}

async function runLoadTest() {
  console.error('Launching high concurrency request test batch...');
  console.error('Targeting: http://localhost:3000/api/data');
  console.error('Sending 20 simultaneous API calls to evaluate traffic smoothing...');

  // Build an array of 20 concurrent request promises
  const requestQueue = Array.from({ length: 20 }, () => fireRequest());

  // Fire all 20 requests at the exact same millisecond
  const statusCodes = await Promise.all(requestQueue);

  // Categorize our results array
  const counts = {
    200: 0, // Allowed immediately or processed from queue
    429: 0, // Dropped due to queue full or timeout
    other: 0,
  };

  statusCodes.forEach((code) => {
    if (counts[code] !== undefined) {
      counts[code]++;
    } else {
      counts['other']++;
    }
  });

  // Display the structural data results safely via stderr stream channels
  console.error('\n--- TEST EXECUTION SUMMARY ---');
  console.error(`Requests Allowed (200 OK):      ${counts[200]}`);
  console.error(`Requests Rejected (429 Error):   ${counts[429]}`);
  console.error(`Unexpected Failures:             ${counts['other']}`);
  console.error('--------------------------------\n');
}

runLoadTest();
