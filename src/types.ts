// Network data types for visualization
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
