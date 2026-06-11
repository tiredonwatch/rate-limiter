const http = require('http');

function fireRequest() {
  return new Promise((resolve) => {
    http.get('http://localhost:3000/api/data', (res) => {
      res.on('data', () => {});
      res.on('end', () => resolve(res.statusCode));
    });
  });
}

async function runLoadTest() {
  console.log('Sending 20 concurrent requests to http://localhost:3000/api/data...');

  const requestPromises = Array.from({ length: 20 }, () => fireRequest());
  const statusCodes = await Promise.all(requestPromises);

  const counts = { 200: 0, 429: 0, other: 0 };

  statusCodes.forEach((code) => {
    if (counts[code] !== undefined) {
      counts[code]++;
    } else {
      counts['other']++;
    }
  });

  console.log('\n--- TEST RESULTS ---');
  console.log(`200 OK (Allowed):   ${counts[200]}`);
  console.log(`429 Too Many:       ${counts[429]}`);
  console.log(`Other:              ${counts['other']}`);
  console.log('--------------------\n');
}

runLoadTest();
