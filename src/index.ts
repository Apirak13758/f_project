import { Elysia, ws } from 'elysia';
import { sheetsService } from './services/googleSheets';
import type { NetworkData, WebSocketMessage } from './types';

const PORT = parseInt(process.env.PORT || '3000');
const HOST = process.env.HOST || '0.0.0.0';

// Store active WebSocket connections
const subscribers = new Set<any>();

// Broadcast message to all connected clients
function broadcastMessage(message: WebSocketMessage) {
  subscribers.forEach((client) => {
    try {
      client.send(JSON.stringify(message));
    } catch (error) {
      console.error('Error sending message to client:', error);
      subscribers.delete(client);
    }
  });
}

// Fetch full network data
async function getNetworkData(): Promise<NetworkData> {
  const [nodes, edges, metrics] = await Promise.all([
    sheetsService.getNodes(),
    sheetsService.getEdges(),
    sheetsService.getMetrics(),
  ]);

  return {
    nodes,
    edges,
    metrics,
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  };
}

const app = new Elysia();

// Health check
app.get('/health', () => ({
  status: 'ok',
  timestamp: new Date().toISOString(),
}));

// REST API endpoints
app.group('/api/v1', (api) => {
  // Get all network data
  api.get('/network', async () => {
    try {
      const data = await getNetworkData();
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching network data:', error);
      return { success: false, error: 'Failed to fetch network data' };
    }
  });

  // Get nodes only
  api.get('/nodes', async () => {
    try {
      const nodes = await sheetsService.getNodes();
      return { success: true, data: nodes };
    } catch (error) {
      console.error('Error fetching nodes:', error);
      return { success: false, error: 'Failed to fetch nodes' };
    }
  });

  // Get edges only
  api.get('/edges', async () => {
    try {
      const edges = await sheetsService.getEdges();
      return { success: true, data: edges };
    } catch (error) {
      console.error('Error fetching edges:', error);
      return { success: false, error: 'Failed to fetch edges' };
    }
  });

  // Get metrics only
  api.get('/metrics', async () => {
    try {
      const metrics = await sheetsService.getMetrics();
      return { success: true, data: metrics };
    } catch (error) {
      console.error('Error fetching metrics:', error);
      return { success: false, error: 'Failed to fetch metrics' };
    }
  });

  // Get all devices
  api.get('/devices', async () => {
    try {
      const devices = await sheetsService.getDevices();
      return { success: true, data: devices };
    } catch (error) {
      console.error('Error fetching devices:', error);
      return { success: false, error: 'Failed to fetch devices' };
    }
  });

  // Get specific device
  api.get('/devices/:id', async ({ params }) => {
    try {
      const devices = await sheetsService.getDevices();
      const device = devices.find((d) => d.id === params.id);
      if (!device) {
        return { success: false, error: 'Device not found' };
      }
      return { success: true, data: device };
    } catch (error) {
      console.error('Error fetching device:', error);
      return { success: false, error: 'Failed to fetch device' };
    }
  });

  // Add new device
  api.post('/devices', async ({ body }) => {
    try {
      const deviceData = body as any;
      await sheetsService.addDevice(deviceData);

      // Broadcast update to all WebSocket subscribers
      broadcastMessage({
        type: 'update',
        payload: {
          action: 'device_added',
          data: deviceData,
        },
        timestamp: new Date().toISOString(),
      });

      return { success: true, message: 'Device added successfully' };
    } catch (error) {
      console.error('Error adding device:', error);
      return { success: false, error: 'Failed to add device' };
    }
  });

  // Update device
  api.patch('/devices/:id', async ({ params, body }) => {
    try {
      const updates = body as any;
      await sheetsService.updateDevice(params.id, updates);

      // Broadcast update
      broadcastMessage({
        type: 'update',
        payload: {
          action: 'device_updated',
          deviceId: params.id,
          data: updates,
        },
        timestamp: new Date().toISOString(),
      });

      return { success: true, message: 'Device updated successfully' };
    } catch (error) {
      console.error('Error updating device:', error);
      return { success: false, error: 'Failed to update device' };
    }
  });

  // Get specific node
  api.get('/nodes/:id', async ({ params }) => {
    try {
      const nodes = await sheetsService.getNodes();
      const node = nodes.find((n) => n.id === params.id);
      if (!node) {
        return { success: false, error: 'Node not found' };
      }
      return { success: true, data: node };
    } catch (error) {
      console.error('Error fetching node:', error);
      return { success: false, error: 'Failed to fetch node' };
    }
  });

  // Add new node
  api.post('/nodes', async ({ body }) => {
    try {
      const nodeData = body as any;
      await sheetsService.addNode(nodeData);

      // Broadcast update to all WebSocket subscribers
      broadcastMessage({
        type: 'update',
        payload: {
          action: 'node_added',
          data: nodeData,
        },
        timestamp: new Date().toISOString(),
      });

      return { success: true, message: 'Node added successfully' };
    } catch (error) {
      console.error('Error adding node:', error);
      return { success: false, error: 'Failed to add node' };
    }
  });

  // Add new edge
  api.post('/edges', async ({ body }) => {
    try {
      const edgeData = body as any;
      await sheetsService.addEdge(edgeData);

      // Broadcast update
      broadcastMessage({
        type: 'update',
        payload: {
          action: 'edge_added',
          data: edgeData,
        },
        timestamp: new Date().toISOString(),
      });

      return { success: true, message: 'Edge added successfully' };
    } catch (error) {
      console.error('Error adding edge:', error);
      return { success: false, error: 'Failed to add edge' };
    }
  });

  // Add metric
  api.post('/metrics', async ({ body }) => {
    try {
      const metricData = body as any;
      await sheetsService.addMetric(metricData);

      // Broadcast update
      broadcastMessage({
        type: 'update',
        payload: {
          action: 'metric_added',
          data: metricData,
        },
        timestamp: new Date().toISOString(),
      });

      return { success: true, message: 'Metric added successfully' };
    } catch (error) {
      console.error('Error adding metric:', error);
      return { success: false, error: 'Failed to add metric' };
    }
  });

  // Update node
  api.patch('/nodes/:id', async ({ params, body }) => {
    try {
      const updates = body as any;
      await sheetsService.updateNode(params.id, updates);

      // Broadcast update
      broadcastMessage({
        type: 'update',
        payload: {
          action: 'node_updated',
          nodeId: params.id,
          data: updates,
        },
        timestamp: new Date().toISOString(),
      });

      return { success: true, message: 'Node updated successfully' };
    } catch (error) {
      console.error('Error updating node:', error);
      return { success: false, error: 'Failed to update node' };
    }
  });

  return api;
});

// WebSocket endpoint
app.ws(
  '/ws',
  {
    open(ws) {
      console.log('Client connected');
      subscribers.add(ws);

      // Send initial data to new subscriber
      getNetworkData().then((data) => {
        try {
          ws.send(
            JSON.stringify({
              type: 'sync',
              payload: data,
              timestamp: new Date().toISOString(),
            })
          );
        } catch (error) {
          console.error('Error sending initial data:', error);
        }
      });
    },
    message(ws, message) {
      try {
        const data: WebSocketMessage = JSON.parse(message.toString());

        switch (data.type) {
          case 'subscribe':
            console.log('Client subscribed to updates');
            break;

          case 'unsubscribe':
            console.log('Client unsubscribed from updates');
            subscribers.delete(ws);
            break;

          default:
            console.log('Unknown message type:', data.type);
        }
      } catch (error) {
        console.error('Error processing WebSocket message:', error);
      }
    },
    close(ws) {
      console.log('Client disconnected');
      subscribers.delete(ws);
    },
  }
);

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Network Data Visualization Server running at http://${HOST}:${PORT}`);
  console.log(`📡 WebSocket available at ws://${HOST}:${PORT}/ws`);
  console.log(`📚 API documentation available at http://${HOST}:${PORT}/api/v1`);
});

export default app;
