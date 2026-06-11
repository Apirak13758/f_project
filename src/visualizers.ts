// Example: Frontend integration with visualization libraries

import { NetworkVisualizationClient } from './client-example';

/**
 * Example: Integration with D3.js for network visualization
 * This shows how to connect the WebSocket server to D3.js force simulation
 */
export class D3NetworkVisualizer {
  private wsClient: NetworkVisualizationClient;
  private svg: SVGElement | null = null;
  private simulation: any = null; // D3 force simulation
  private nodes: any[] = [];
  private links: any[] = [];

  constructor(svgSelector: string) {
    this.wsClient = new NetworkVisualizationClient();

    // Select SVG element
    this.svg = document.querySelector(svgSelector) as SVGElement;
    if (!this.svg) {
      console.error(`SVG element not found: ${svgSelector}`);
    }

    this.setupWebSocketHandlers();
  }

  private setupWebSocketHandlers() {
    // Handle initial data sync
    this.wsClient.on('sync', (data) => {
      console.log('Received initial network data');
      this.nodes = data.nodes || [];
      this.links = data.edges || [];
      this.updateVisualization();
    });

    // Handle real-time updates
    this.wsClient.on('update', (data) => {
      if (data.action === 'node_added') {
        this.nodes.push(data.data);
        this.updateVisualization();
      } else if (data.action === 'edge_added') {
        this.links.push(data.data);
        this.updateVisualization();
      } else if (data.action === 'node_updated') {
        const node = this.nodes.find((n) => n.id === data.nodeId);
        if (node) {
          Object.assign(node, data.data);
          this.updateVisualization();
        }
      }
    });
  }

  private updateVisualization() {
    if (!this.svg) return;

    // This is a simplified example
    // You would need to use d3.js library to implement full visualization

    console.log(`Visualizing ${this.nodes.length} nodes and ${this.links.length} links`);

    // D3.js example (pseudo-code, requires d3.js library):
    /*
    const width = this.svg.clientWidth;
    const height = this.svg.clientHeight;

    // Create force simulation
    this.simulation = d3
      .forceSimulation(this.nodes)
      .force('link', d3.forceLink(this.links).id((d: any) => d.id))
      .force('charge', d3.forceManyBody().strength(-300))
      .force('center', d3.forceCenter(width / 2, height / 2));

    // Create SVG groups
    const g = d3.select(this.svg);

    // Add links
    const link = g
      .selectAll('line')
      .data(this.links)
      .join('line')
      .attr('stroke', '#999')
      .attr('stroke-opacity', 0.6);

    // Add nodes
    const node = g
      .selectAll('circle')
      .data(this.nodes)
      .join('circle')
      .attr('r', 5)
      .attr('fill', (d: any) => this.getNodeColor(d.status))
      .call(drag(this.simulation));

    // Update positions on simulation tick
    this.simulation.on('tick', () => {
      link
        .attr('x1', (d: any) => d.source.x)
        .attr('y1', (d: any) => d.source.y)
        .attr('x2', (d: any) => d.target.x)
        .attr('y2', (d: any) => d.target.y);

      node.attr('cx', (d: any) => d.x).attr('cy', (d: any) => d.y);
    });
    */
  }

  private getNodeColor(status: string): string {
    switch (status) {
      case 'active':
        return '#00ff00';
      case 'inactive':
        return '#cccccc';
      case 'warning':
        return '#ffaa00';
      case 'error':
        return '#ff0000';
      default:
        return '#0088ff';
    }
  }

  async connect() {
    try {
      await this.wsClient.connect();
      this.wsClient.subscribe();
      console.log('Connected to network visualization server');
    } catch (error) {
      console.error('Failed to connect:', error);
    }
  }

  disconnect() {
    this.wsClient.disconnect();
  }
}

/**
 * Example: Integration with Three.js for 3D network visualization
 */
export class ThreeNetworkVisualizer {
  private wsClient: NetworkVisualizationClient;
  private scene: any = null; // THREE.Scene
  private camera: any = null; // THREE.Camera
  private renderer: any = null; // THREE.Renderer
  private nodeObjects: Map<string, any> = new Map();
  private lineObjects: Map<string, any> = new Map();

  constructor(containerSelector: string) {
    this.wsClient = new NetworkVisualizationClient();

    // Initialize Three.js (requires three.js library)
    // this.initializeThreeJS(containerSelector);

    this.setupWebSocketHandlers();
  }

  private setupWebSocketHandlers() {
    this.wsClient.on('sync', (data) => {
      console.log('Received network data for 3D visualization');
      this.renderNetwork(data);
    });

    this.wsClient.on('update', (data) => {
      if (data.action === 'node_added') {
        this.addNode3D(data.data);
      } else if (data.action === 'edge_added') {
        this.addEdge3D(data.data);
      } else if (data.action === 'node_updated') {
        this.updateNode3D(data.nodeId, data.data);
      }
    });
  }

  private renderNetwork(data: any) {
    // Render all nodes and edges in 3D
    console.log(`Rendering ${data.nodes.length} nodes in 3D`);
    console.log(`Rendering ${data.edges.length} edges in 3D`);

    // Three.js implementation would go here
  }

  private addNode3D(node: any) {
    console.log(`Adding 3D node: ${node.label}`);
    // Create Three.js sphere for node
  }

  private addEdge3D(edge: any) {
    console.log(`Adding 3D edge: ${edge.source} → ${edge.target}`);
    // Create Three.js line for edge
  }

  private updateNode3D(nodeId: string, updates: any) {
    console.log(`Updating 3D node: ${nodeId}`);
    // Update node properties in Three.js
  }

  async connect() {
    try {
      await this.wsClient.connect();
      this.wsClient.subscribe();
      console.log('Connected to 3D network visualization');
    } catch (error) {
      console.error('Failed to connect:', error);
    }
  }

  disconnect() {
    this.wsClient.disconnect();
  }
}

/**
 * Example: Simple HTML/Canvas based visualization
 */
export class CanvasNetworkVisualizer {
  private wsClient: NetworkVisualizationClient;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private nodes: any[] = [];
  private edges: any[] = [];
  private animationId: number | null = null;

  constructor(canvasSelector: string) {
    this.wsClient = new NetworkVisualizationClient();
    this.canvas = document.querySelector(canvasSelector) as HTMLCanvasElement;
    this.ctx = this.canvas?.getContext('2d') || null;

    this.setupWebSocketHandlers();
    this.startAnimation();
  }

  private setupWebSocketHandlers() {
    this.wsClient.on('sync', (data) => {
      this.nodes = data.nodes || [];
      this.edges = data.edges || [];
      console.log('Network data received');
    });

    this.wsClient.on('update', (data) => {
      if (data.action === 'node_added') {
        this.nodes.push(data.data);
      } else if (data.action === 'edge_added') {
        this.edges.push(data.data);
      }
    });
  }

  private startAnimation() {
    const animate = () => {
      this.draw();
      this.animationId = requestAnimationFrame(animate);
    };
    animate();
  }

  private draw() {
    if (!this.ctx || !this.canvas) return;

    // Clear canvas
    this.ctx.fillStyle = '#f0f0f0';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Draw edges
    this.ctx.strokeStyle = '#999999';
    this.ctx.lineWidth = 2;

    this.edges.forEach((edge) => {
      const source = this.nodes.find((n) => n.id === edge.source);
      const target = this.nodes.find((n) => n.id === edge.target);

      if (source && target) {
        this.ctx!.beginPath();
        this.ctx!.moveTo(source.x || 0, source.y || 0);
        this.ctx!.lineTo(target.x || 0, target.y || 0);
        this.ctx!.stroke();
      }
    });

    // Draw nodes
    this.nodes.forEach((node) => {
      const x = node.x || Math.random() * this.canvas!.width;
      const y = node.y || Math.random() * this.canvas!.height;

      // Draw circle
      this.ctx!.fillStyle = this.getNodeColor(node.status);
      this.ctx!.beginPath();
      this.ctx!.arc(x, y, 8, 0, 2 * Math.PI);
      this.ctx!.fill();

      // Draw label
      this.ctx!.fillStyle = '#000000';
      this.ctx!.font = '12px Arial';
      this.ctx!.fillText(node.label, x + 12, y);
    });
  }

  private getNodeColor(status: string): string {
    switch (status) {
      case 'active':
        return '#00cc00';
      case 'inactive':
        return '#cccccc';
      case 'warning':
        return '#ffaa00';
      case 'error':
        return '#ff0000';
      default:
        return '#0088ff';
    }
  }

  async connect() {
    try {
      await this.wsClient.connect();
      this.wsClient.subscribe();
      console.log('Connected to canvas visualizer');
    } catch (error) {
      console.error('Failed to connect:', error);
    }
  }

  disconnect() {
    this.wsClient.disconnect();
    if (this.animationId !== null) {
      cancelAnimationFrame(this.animationId);
    }
  }
}

/**
 * Example: Real-time metrics dashboard
 */
export class MetricsDashboard {
  private wsClient: NetworkVisualizationClient;
  private metrics: Map<string, any[]> = new Map();
  private nodeMetrics: Map<string, any> = new Map();

  constructor() {
    this.wsClient = new NetworkVisualizationClient();
    this.setupWebSocketHandlers();
  }

  private setupWebSocketHandlers() {
    this.wsClient.on('sync', (data) => {
      const metrics = data.metrics || [];
      metrics.forEach((metric: any) => {
        this.addMetricData(metric);
      });
      this.renderDashboard();
    });

    this.wsClient.on('update', (data) => {
      if (data.action === 'metric_added') {
        this.addMetricData(data.data);
        this.renderDashboard();
      }
    });
  }

  private addMetricData(metric: any) {
    const key = `${metric.nodeId}-${metric.metricName}`;

    if (!this.metrics.has(key)) {
      this.metrics.set(key, []);
    }

    const data = this.metrics.get(key)!;
    data.push(metric);

    // Keep only last 100 data points
    if (data.length > 100) {
      data.shift();
    }

    // Update node metrics summary
    if (!this.nodeMetrics.has(metric.nodeId)) {
      this.nodeMetrics.set(metric.nodeId, {});
    }

    const nodeData = this.nodeMetrics.get(metric.nodeId)!;
    nodeData[metric.metricName] = metric.value;
  }

  private renderDashboard() {
    // Render metrics dashboard
    console.log('Rendering metrics dashboard');
    console.log(`Active metrics: ${this.metrics.size}`);
    console.log(`Nodes with metrics: ${this.nodeMetrics.size}`);

    // Implementation would display charts, gauges, etc.
  }

  async connect() {
    try {
      await this.wsClient.connect();
      this.wsClient.subscribe();
      console.log('Connected to metrics dashboard');
    } catch (error) {
      console.error('Failed to connect:', error);
    }
  }

  disconnect() {
    this.wsClient.disconnect();
  }
}

// Export all visualizers
export {
  D3NetworkVisualizer,
  ThreeNetworkVisualizer,
  CanvasNetworkVisualizer,
  MetricsDashboard,
};
