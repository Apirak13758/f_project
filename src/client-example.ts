// Example WebSocket client for the Network Data Visualization server

class NetworkVisualizationClient {
  private ws: WebSocket | null = null;
  private url: string;
  private messageHandlers: Map<string, (data: any) => void> = new Map();
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000; // 1 second

  constructor(url: string = 'ws://localhost:3000/ws') {
    this.url = url;
  }

  /**
   * Connect to the WebSocket server
   */
  public connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(this.url);

        this.ws.onopen = () => {
          console.log('✅ Connected to Network Data Server');
          this.reconnectAttempts = 0;
          resolve();
        };

        this.ws.onmessage = (event) => {
          this.handleMessage(event.data);
        };

        this.ws.onerror = (error) => {
          console.error('❌ WebSocket error:', error);
          reject(error);
        };

        this.ws.onclose = () => {
          console.log('🔌 Disconnected from server');
          this.attemptReconnect();
        };
      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * Disconnect from the server
   */
  public disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  /**
   * Subscribe to updates
   */
  public subscribe(): void {
    this.send({
      type: 'subscribe',
      payload: {},
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Unsubscribe from updates
   */
  public unsubscribe(): void {
    this.send({
      type: 'unsubscribe',
      payload: {},
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Register a message handler for a specific message type
   */
  public on(messageType: string, handler: (data: any) => void): void {
    this.messageHandlers.set(messageType, handler);
  }

  /**
   * Send a message to the server
   */
  public send(message: any): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    } else {
      console.warn('⚠️ WebSocket is not connected');
    }
  }

  /**
   * Handle incoming messages
   */
  private handleMessage(data: string): void {
    try {
      const message = JSON.parse(data);
      console.log('📨 Received:', message);

      const handler = this.messageHandlers.get(message.type);
      if (handler) {
        handler(message.payload);
      }

      // Emit generic message event
      const genericHandler = this.messageHandlers.get('*');
      if (genericHandler) {
        genericHandler(message);
      }
    } catch (error) {
      console.error('❌ Error parsing message:', error);
    }
  }

  /**
   * Attempt to reconnect to the server
   */
  private attemptReconnect(): void {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      const delay = this.reconnectDelay * this.reconnectAttempts;
      console.log(`🔄 Attempting to reconnect in ${delay}ms... (${this.reconnectAttempts}/${this.maxReconnectAttempts})`);

      setTimeout(() => {
        this.connect().catch((error) => {
          console.error('❌ Reconnection failed:', error);
        });
      }, delay);
    } else {
      console.error('❌ Max reconnection attempts reached');
    }
  }

  /**
   * Get the connection state
   */
  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }
}

// REST API Client
class NetworkDataAPIClient {
  private baseURL: string;

  constructor(baseURL: string = 'http://localhost:3000/api/v1') {
    this.baseURL = baseURL;
  }

  /**
   * Get all network data
   */
  async getNetworkData() {
    return this.request('/network', 'GET');
  }

  /**
   * Get all nodes
   */
  async getNodes() {
    return this.request('/nodes', 'GET');
  }

  /**
   * Get all edges
   */
  async getEdges() {
    return this.request('/edges', 'GET');
  }

  /**
   * Get all metrics
   */
  async getMetrics() {
    return this.request('/metrics', 'GET');
  }

  /**
   * Get a specific node
   */
  async getNode(nodeId: string) {
    return this.request(`/nodes/${nodeId}`, 'GET');
  }

  /**
   * Add a new node
   */
  async addNode(node: any) {
    return this.request('/nodes', 'POST', node);
  }

  /**
   * Add a new edge
   */
  async addEdge(edge: any) {
    return this.request('/edges', 'POST', edge);
  }

  /**
   * Add a metric
   */
  async addMetric(metric: any) {
    return this.request('/metrics', 'POST', metric);
  }

  /**
   * Update a node
   */
  async updateNode(nodeId: string, updates: any) {
    return this.request(`/nodes/${nodeId}`, 'PATCH', updates);
  }

  /**
   * Make a request to the API
   */
  private async request(path: string, method: string = 'GET', body?: any) {
    const options: RequestInit = {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (body) {
      options.body = JSON.stringify(body);
    }

    try {
      const response = await fetch(`${this.baseURL}${path}`, options);
      return await response.json();
    } catch (error) {
      console.error(`❌ API request failed:`, error);
      throw error;
    }
  }
}

// Example usage
export async function example() {
  // Initialize clients
  const wsClient = new NetworkVisualizationClient();
  const apiClient = new NetworkDataAPIClient();

  // Handle different message types
  wsClient.on('sync', (data) => {
    console.log('📊 Initial network data:', data);
  });

  wsClient.on('update', (data) => {
    console.log('🔄 Network update:', data);
  });

  // Connect to WebSocket
  await wsClient.connect();

  // Subscribe to updates
  wsClient.subscribe();

  // Get data via REST API
  try {
    const nodes = await apiClient.getNodes();
    console.log('📌 Nodes:', nodes);

    // Add a new node
    await apiClient.addNode({
      id: 'new-node-1',
      label: 'New Node',
      nodeType: 'server',
      status: 'active',
      x: 100,
      y: 200,
    });

    // Get updated nodes
    const updatedNodes = await apiClient.getNodes();
    console.log('📌 Updated nodes:', updatedNodes);
  } catch (error) {
    console.error('Error during example:', error);
  }

  // Keep connection alive
  // Disconnect after 30 seconds
  setTimeout(() => {
    wsClient.disconnect();
  }, 30000);
}

// Export for use in other modules
export { NetworkVisualizationClient, NetworkDataAPIClient };
