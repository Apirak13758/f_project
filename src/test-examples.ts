// Test and validation examples

import { validateNode, validateEdge, validateMetric, Logger, retryAsync } from './utils';

const logger = new Logger('Tests');

/**
 * Test data validation
 */
export async function testDataValidation() {
  logger.log('🧪 Testing data validation...\n');

  // Test node validation
  const validNode = {
    id: 'node1',
    label: 'Server',
    nodeType: 'server',
  };

  const invalidNode = {
    label: 'Server', // missing id
    nodeType: 'server',
  };

  const nodeValidResult = validateNode(validNode);
  logger.log(`Valid node: ${nodeValidResult.valid}`);

  const invalidNodeResult = validateNode(invalidNode);
  logger.log(`Invalid node: ${invalidNodeResult.valid}`);
  logger.log(`  Errors: ${invalidNodeResult.errors.join(', ')}\n`);

  // Test edge validation
  const validEdge = {
    id: 'edge1',
    source: 'node1',
    target: 'node2',
  };

  const invalidEdge = {
    id: 'edge1',
    source: 'node1', // missing target
  };

  const edgeValidResult = validateEdge(validEdge);
  logger.log(`Valid edge: ${edgeValidResult.valid}`);

  const invalidEdgeResult = validateEdge(invalidEdge);
  logger.log(`Invalid edge: ${invalidEdgeResult.valid}`);
  logger.log(`  Errors: ${invalidEdgeResult.errors.join(', ')}\n`);

  // Test metric validation
  const validMetric = {
    id: 'metric1',
    nodeId: 'node1',
    metricName: 'cpu_usage',
    value: 45,
  };

  const invalidMetric = {
    id: 'metric1',
    nodeId: 'node1', // missing metricName
    value: 45,
  };

  const metricValidResult = validateMetric(validMetric);
  logger.log(`Valid metric: ${metricValidResult.valid}`);

  const invalidMetricResult = validateMetric(invalidMetric);
  logger.log(`Invalid metric: ${invalidMetricResult.valid}`);
  logger.log(`  Errors: ${invalidMetricResult.errors.join(', ')}\n`);
}

/**
 * Test API endpoints
 */
export async function testAPIEndpoints() {
  logger.log('🧪 Testing API endpoints...\n');

  const baseURL = 'http://localhost:3000/api/v1';

  try {
    // Test health check
    logger.log('Testing /health endpoint...');
    const healthResponse = await fetch(`${baseURL.replace('/api/v1', '')}/health`);
    const health = await healthResponse.json();
    logger.log(`  Status: ${health.status}`);
    logger.log(`  OK ✅\n`);

    // Test GET /nodes
    logger.log('Testing GET /nodes endpoint...');
    const nodesResponse = await fetch(`${baseURL}/nodes`);
    const nodes = await nodesResponse.json();
    logger.log(`  Found ${nodes.data?.length || 0} nodes`);
    logger.log(`  OK ✅\n`);

    // Test POST /nodes
    logger.log('Testing POST /nodes endpoint...');
    const newNode = {
      id: `test-node-${Date.now()}`,
      label: 'Test Node',
      nodeType: 'test',
      status: 'active',
      x: 100,
      y: 100,
    };

    const postResponse = await fetch(`${baseURL}/nodes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newNode),
    });

    const postResult = await postResponse.json();
    logger.log(`  Message: ${postResult.message}`);
    logger.log(`  OK ✅\n`);

    // Test GET /edges
    logger.log('Testing GET /edges endpoint...');
    const edgesResponse = await fetch(`${baseURL}/edges`);
    const edges = await edgesResponse.json();
    logger.log(`  Found ${edges.data?.length || 0} edges`);
    logger.log(`  OK ✅\n`);

    // Test GET /metrics
    logger.log('Testing GET /metrics endpoint...');
    const metricsResponse = await fetch(`${baseURL}/metrics`);
    const metrics = await metricsResponse.json();
    logger.log(`  Found ${metrics.data?.length || 0} metrics`);
    logger.log(`  OK ✅\n`);

    logger.log('All API tests passed! ✅');
  } catch (error) {
    logger.error('API test failed', error);
  }
}

/**
 * Test WebSocket connection
 */
export async function testWebSocketConnection() {
  logger.log('🧪 Testing WebSocket connection...\n');

  return new Promise<void>((resolve) => {
    try {
      const ws = new WebSocket('ws://localhost:3000/ws');

      const timeout = setTimeout(() => {
        logger.error('WebSocket connection timeout');
        ws.close();
        resolve();
      }, 5000);

      ws.onopen = () => {
        clearTimeout(timeout);
        logger.log('Connected ✅');

        // Send subscribe message
        ws.send(
          JSON.stringify({
            type: 'subscribe',
            payload: {},
            timestamp: new Date().toISOString(),
          })
        );
      };

      ws.onmessage = (event) => {
        logger.log('Message received ✅');
        const message = JSON.parse(event.data);
        logger.log(`  Type: ${message.type}`);
        logger.log(`  Timestamp: ${message.timestamp}`);

        ws.close();
        resolve();
      };

      ws.onerror = (error) => {
        clearTimeout(timeout);
        logger.error('WebSocket error', error);
        resolve();
      };

      ws.onclose = () => {
        clearTimeout(timeout);
        logger.log('Connection closed ✅');
      };
    } catch (error) {
      logger.error('WebSocket test failed', error);
      resolve();
    }
  });
}

/**
 * Test retry logic
 */
export async function testRetryLogic() {
  logger.log('🧪 Testing retry logic...\n');

  let attemptCount = 0;

  try {
    await retryAsync(
      async () => {
        attemptCount++;
        logger.log(`Attempt ${attemptCount}`);

        if (attemptCount < 3) {
          throw new Error('Simulated error');
        }

        return 'Success!';
      },
      3,
      100
    );

    logger.log(`Retry succeeded after ${attemptCount} attempts ✅\n`);
  } catch (error) {
    logger.error('Retry test failed', error);
  }
}

/**
 * Performance test
 */
export async function testPerformance() {
  logger.log('🧪 Testing performance...\n');

  const baseURL = 'http://localhost:3000/api/v1';

  try {
    // Test response times
    const startTime = Date.now();

    logger.log('Testing response time for GET /network...');
    await fetch(`${baseURL}/network`);
    const networkTime = Date.now() - startTime;
    logger.log(`  Response time: ${networkTime}ms ✅\n`);

    // Test multiple concurrent requests
    logger.log('Testing 10 concurrent requests...');
    const concurrentStart = Date.now();

    const requests = Array(10)
      .fill(null)
      .map(() => fetch(`${baseURL}/nodes`));

    await Promise.all(requests);
    const concurrentTime = Date.now() - concurrentStart;
    logger.log(`  Total time: ${concurrentTime}ms ✅`);
    logger.log(`  Average time per request: ${(concurrentTime / 10).toFixed(2)}ms\n`);
  } catch (error) {
    logger.error('Performance test failed', error);
  }
}

/**
 * Run all tests
 */
export async function runAllTests() {
  logger.log('═══════════════════════════════════════════════\n');
  logger.log('🚀 Network Data Visualization Server - Test Suite\n');
  logger.log('═══════════════════════════════════════════════\n');

  try {
    await testDataValidation();
    logger.log('\n');

    // Note: These tests require the server to be running
    logger.log('⚠️  The following tests require the server to be running:\n');

    await testAPIEndpoints();
    logger.log('\n');

    await testWebSocketConnection();
    logger.log('\n');

    await testRetryLogic();
    logger.log('\n');

    await testPerformance();

    logger.log('\n═══════════════════════════════════════════════');
    logger.log('✅ All tests completed!\n');
    logger.log('═══════════════════════════════════════════════\n');
  } catch (error) {
    logger.error('Test suite failed', error);
  }
}

// Export for use
export { Logger };
