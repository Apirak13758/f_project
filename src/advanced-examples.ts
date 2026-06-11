// Advanced usage examples for the Network Data Visualization server

import { NetworkVisualizationClient, NetworkDataAPIClient } from './client-example';
import {
  calculateNetworkStats,
  findConnectedComponents,
  findShortestPath,
  generateId,
  Logger,
} from './utils';

const logger = new Logger('AdvancedExample');

/**
 * Example: Monitor network in real-time
 */
export async function monitorNetworkRealTime() {
  const wsClient = new NetworkVisualizationClient();
  const apiClient = new NetworkDataAPIClient();

  wsClient.on('sync', async (data) => {
    logger.log('📊 Initial sync received');
    logger.log(`Nodes: ${data.nodes.length}, Edges: ${data.edges.length}, Metrics: ${data.metrics.length}`);

    // Calculate network statistics
    const stats = calculateNetworkStats(data.nodes, data.edges);
    logger.log('📈 Network Statistics:', stats);

    // Find connected components
    const components = findConnectedComponents(data.nodes, data.edges);
    logger.log(`🔗 Found ${components.length} connected components:`, components);
  });

  wsClient.on('update', (data) => {
    if (data.action === 'node_added') {
      logger.log(`✨ New node added: ${data.data.label}`);
    } else if (data.action === 'edge_added') {
      logger.log(`🔗 New edge added: ${data.data.source} → ${data.data.target}`);
    } else if (data.action === 'metric_added') {
      logger.log(`📊 New metric: ${data.data.metricName} = ${data.data.value}`);
    }
  });

  await wsClient.connect();
  wsClient.subscribe();
}

/**
 * Example: Build network topology
 */
export async function buildNetworkTopology() {
  const apiClient = new NetworkDataAPIClient();

  try {
    // Define network structure
    const nodes = [
      {
        id: generateId('node'),
        label: 'Main Server',
        nodeType: 'server',
        status: 'active',
        x: 200,
        y: 100,
      },
      {
        id: generateId('node'),
        label: 'Database',
        nodeType: 'database',
        status: 'active',
        x: 200,
        y: 250,
      },
      {
        id: generateId('node'),
        label: 'Cache Server',
        nodeType: 'cache',
        status: 'active',
        x: 400,
        y: 100,
      },
      {
        id: generateId('node'),
        label: 'Client 1',
        nodeType: 'client',
        status: 'active',
        x: 50,
        y: 100,
      },
      {
        id: generateId('node'),
        label: 'Client 2',
        nodeType: 'client',
        status: 'active',
        x: 50,
        y: 250,
      },
    ];

    // Add all nodes
    logger.log('Adding nodes...');
    for (const node of nodes) {
      await apiClient.addNode(node);
      logger.log(`  Added: ${node.label}`);
    }

    // Define connections
    const edges = [
      {
        id: generateId('edge'),
        source: nodes[3].id,
        target: nodes[0].id,
        label: 'HTTP',
        weight: 10,
        edgeType: 'http',
      },
      {
        id: generateId('edge'),
        source: nodes[4].id,
        target: nodes[0].id,
        label: 'HTTP',
        weight: 10,
        edgeType: 'http',
      },
      {
        id: generateId('edge'),
        source: nodes[0].id,
        target: nodes[1].id,
        label: 'SQL',
        weight: 20,
        edgeType: 'database',
      },
      {
        id: generateId('edge'),
        source: nodes[0].id,
        target: nodes[2].id,
        label: 'Redis',
        weight: 15,
        edgeType: 'cache',
      },
    ];

    // Add all edges
    logger.log('Adding edges...');
    for (const edge of edges) {
      await apiClient.addEdge(edge);
      logger.log(`  Added: ${edge.source} → ${edge.target}`);
    }

    // Get the complete network
    const result = await apiClient.getNetworkData();
    logger.log(`✅ Network built with ${result.data.nodes.length} nodes and ${result.data.edges.length} edges`);

    return result.data;
  } catch (error) {
    logger.error('Failed to build topology', error);
  }
}

/**
 * Example: Monitor specific node
 */
export async function monitorNodeMetrics(nodeId: string) {
  const apiClient = new NetworkDataAPIClient();

  try {
    // Get node details
    const result = await apiClient.getNode(nodeId);
    if (!result.success) {
      logger.error(`Node ${nodeId} not found`);
      return;
    }

    const node = result.data;
    logger.log(`📌 Monitoring node: ${node.label}`);

    // Simulate adding metrics
    const metrics = ['cpu_usage', 'memory_usage', 'network_latency', 'requests_per_sec'];

    setInterval(async () => {
      for (const metricName of metrics) {
        const value = Math.floor(Math.random() * 100);
        const metric = {
          id: generateId('metric'),
          timestamp: new Date().toISOString(),
          nodeId: nodeId,
          metricName,
          value,
          unit: metricName === 'network_latency' ? 'ms' : '%',
        };

        await apiClient.addMetric(metric);
        logger.log(`  ${metricName}: ${value}`);
      }
    }, 5000); // Update every 5 seconds
  } catch (error) {
    logger.error('Failed to monitor node', error);
  }
}

/**
 * Example: Find network path between two nodes
 */
export async function findNetworkPath(startNodeId: string, endNodeId: string) {
  try {
    const apiClient = new NetworkDataAPIClient();
    const result = await apiClient.getNetworkData();

    if (!result.success) {
      logger.error('Failed to get network data');
      return;
    }

    const { nodes, edges } = result.data;
    const path = findShortestPath(nodes, edges, startNodeId, endNodeId);

    if (path) {
      logger.log(`🛣️ Path from ${startNodeId} to ${endNodeId}:`);
      logger.log(`   ${path.join(' → ')}`);
      logger.log(`   Distance: ${path.length - 1} hops`);
    } else {
      logger.log(`❌ No path found between ${startNodeId} and ${endNodeId}`);
    }

    return path;
  } catch (error) {
    logger.error('Failed to find path', error);
  }
}

/**
 * Example: Full integration demo
 */
export async function fullIntegrationDemo() {
  logger.log('🚀 Starting full integration demo');

  try {
    // 1. Build topology
    logger.log('\n1️⃣ Building network topology...');
    const networkData = await buildNetworkTopology();
    if (!networkData) throw new Error('Failed to build topology');

    const mainServer = networkData.nodes.find((n) => n.label === 'Main Server');
    if (!mainServer) throw new Error('Main server not found');

    // 2. Calculate statistics
    logger.log('\n2️⃣ Calculating network statistics...');
    const stats = calculateNetworkStats(networkData.nodes, networkData.edges);
    logger.log('Statistics:', stats);

    // 3. Find connected components
    logger.log('\n3️⃣ Finding connected components...');
    const components = findConnectedComponents(networkData.nodes, networkData.edges);
    components.forEach((comp) => {
      logger.log(`  Component ${comp.component}: ${comp.nodeIds.length} nodes`);
    });

    // 4. Find paths
    logger.log('\n4️⃣ Finding network paths...');
    if (networkData.nodes.length >= 2) {
      const start = networkData.nodes[0];
      const end = networkData.nodes[networkData.nodes.length - 1];
      await findNetworkPath(start.id, end.id);
    }

    // 5. Start monitoring
    logger.log('\n5️⃣ Starting real-time monitoring...');
    await monitorNetworkRealTime();

    logger.log('\n✅ Demo complete!');
  } catch (error) {
    logger.error('Demo failed', error);
  }
}

// Run examples
if (import.meta.main) {
  // Uncomment to run specific example:
  // await buildNetworkTopology();
  // await monitorNetworkRealTime();
  // await findNetworkPath('node-1', 'node-2');
  // await fullIntegrationDemo();

  logger.log('Include examples in your code to run them');
}
