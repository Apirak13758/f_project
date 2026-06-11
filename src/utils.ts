// Utility functions for the server

export class Logger {
  private prefix: string;

  constructor(prefix: string) {
    this.prefix = prefix;
  }

  log(message: string, data?: any) {
    console.log(`[${this.prefix}] ${message}`, data || '');
  }

  error(message: string, error?: any) {
    console.error(`[${this.prefix}] ERROR: ${message}`, error || '');
  }

  warn(message: string, data?: any) {
    console.warn(`[${this.prefix}] WARNING: ${message}`, data || '');
  }

  debug(message: string, data?: any) {
    if (process.env.DEBUG) {
      console.log(`[${this.prefix}] DEBUG: ${message}`, data || '');
    }
  }

  info(message: string, data?: any) {
    console.info(`[${this.prefix}] INFO: ${message}`, data || '');
  }
}

/**
 * Generate a unique ID for network elements
 */
export function generateId(prefix: string = 'item'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Validate node data
 */
export function validateNode(node: any): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!node.id) errors.push('Node must have an id');
  if (!node.label) errors.push('Node must have a label');
  if (!node.nodeType) errors.push('Node must have a nodeType');

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Validate edge data
 */
export function validateEdge(edge: any): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!edge.id) errors.push('Edge must have an id');
  if (!edge.source) errors.push('Edge must have a source');
  if (!edge.target) errors.push('Edge must have a target');

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Validate metric data
 */
export function validateMetric(metric: any): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!metric.id) errors.push('Metric must have an id');
  if (!metric.nodeId) errors.push('Metric must have a nodeId');
  if (!metric.metricName) errors.push('Metric must have a metricName');
  if (metric.value === undefined || metric.value === null) errors.push('Metric must have a value');

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Convert timestamp to ISO string
 */
export function getTimestamp(): string {
  return new Date().toISOString();
}

/**
 * Retry async function with exponential backoff
 */
export async function retryAsync<T>(
  fn: () => Promise<T>,
  maxAttempts: number = 3,
  delayMs: number = 1000
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      if (attempt < maxAttempts) {
        const delay = delayMs * Math.pow(2, attempt - 1);
        console.warn(
          `Attempt ${attempt} failed, retrying in ${delay}ms...`,
          lastError.message
        );
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError || new Error('All retry attempts failed');
}

/**
 * Calculate network statistics
 */
export function calculateNetworkStats(nodes: any[], edges: any[]) {
  const nodeCount = nodes.length;
  const edgeCount = edges.length;
  const avgDegree = nodeCount > 0 ? (edgeCount * 2) / nodeCount : 0;

  const activeNodes = nodes.filter((n) => n.status === 'active').length;
  const inactiveNodes = nodes.filter((n) => n.status === 'inactive').length;

  return {
    nodeCount,
    edgeCount,
    avgDegree: parseFloat(avgDegree.toFixed(2)),
    activeNodes,
    inactiveNodes,
    activePercentage: nodeCount > 0 ? ((activeNodes / nodeCount) * 100).toFixed(2) : 0,
  };
}

/**
 * Find connected components in the network
 */
export function findConnectedComponents(
  nodes: any[],
  edges: any[]
): Array<{ component: number; nodeIds: string[] }> {
  const nodeIds = nodes.map((n) => n.id);
  const visited = new Set<string>();
  const components: Array<{ component: number; nodeIds: string[] }> = [];

  const getConnected = (nodeId: string): Set<string> => {
    const connected = new Set<string>();
    const stack = [nodeId];

    while (stack.length > 0) {
      const current = stack.pop()!;
      if (visited.has(current)) continue;
      visited.add(current);
      connected.add(current);

      edges.forEach((edge) => {
        if (edge.source === current && !visited.has(edge.target)) {
          stack.push(edge.target);
        }
        if (edge.target === current && !visited.has(edge.source)) {
          stack.push(edge.source);
        }
      });
    }

    return connected;
  };

  let componentNumber = 0;
  nodeIds.forEach((nodeId) => {
    if (!visited.has(nodeId)) {
      const connected = getConnected(nodeId);
      components.push({
        component: componentNumber++,
        nodeIds: Array.from(connected),
      });
    }
  });

  return components;
}

/**
 * Find shortest path between two nodes
 */
export function findShortestPath(
  nodes: any[],
  edges: any[],
  startId: string,
  endId: string
): string[] | null {
  const adjacency: Record<string, string[]> = {};

  nodes.forEach((node) => {
    adjacency[node.id] = [];
  });

  edges.forEach((edge) => {
    adjacency[edge.source].push(edge.target);
    adjacency[edge.target].push(edge.source);
  });

  const queue: Array<{ node: string; path: string[] }> = [
    { node: startId, path: [startId] },
  ];
  const visited = new Set<string>([startId]);

  while (queue.length > 0) {
    const { node, path } = queue.shift()!;

    if (node === endId) {
      return path;
    }

    adjacency[node]?.forEach((neighbor) => {
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        queue.push({ node: neighbor, path: [...path, neighbor] });
      }
    });
  }

  return null;
}
