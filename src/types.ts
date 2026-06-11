// Network data types for visualization

export interface NetworkNode {
  id: string;
  label: string;
  nodeType: string;
  status?: 'active' | 'inactive' | 'warning' | 'error';
  x?: number;
  y?: number;
  metadata?: Record<string, any>;
}

export interface NetworkEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  weight?: number;
  edgeType?: string;
  metadata?: Record<string, any>;
}

export interface NetworkMetric {
  id: string;
  timestamp: string;
  nodeId: string;
  metricName: string;
  value: number | string;
  unit?: string;
}

export interface NetworkData {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  metrics: NetworkMetric[];
  timestamp: string;
  version: string;
}

export interface Device {
  id?: string;
  rack: string;
  vendor: string;
  deviceType: string;
  deviceName: string;
  rackName: string;
  description: string;
  deviceDetailIPType: string;
  deviceDetail: string;
  status: 'Active' | 'Inactive' | 'Maintenance';
  vlan: string;
  typeOfIP: string;
  accessIP: string;
  accessType?: string;
  assetNumber?: string;
  serialNumber?: string;
  credentialHint?: string;
  notes?: string;
}

export interface WebSocketMessage {
  type: 'update' | 'sync' | 'subscribe' | 'unsubscribe';
  payload: any;
  timestamp: string;
}
