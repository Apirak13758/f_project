// Network data types for visualization
export interface Device {
  id?: string;
  rack: string;
  vendor: string;
  deviceType: string;
  deviceName: string;
  rackName: string;
  description: string;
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

// ==================== Services Sheet ====================
export interface ServiceRecord {
  id?: string;
  rack: string;
  device: string;
  serviceType: string;
  managementIP: string;
  vmName: string;
  domainName: string;
  newVLAN: string;
  status: 'Active' | 'Inactive';
  owner: string;
  user: string;
  credentials: string;
  note: string;
}

// ==================== VLAN Sheet ====================
export interface VlanRecord {
  id?: string;
  vlan: number;
  roomId: string;
  name: string;
  vlanPlusName: string;
  ipType: 'Public' | 'Private';
  networkAddress: string;
  subnet: number;
  gatewayAddress: string;
  firstHost: string;
  lastHost: string;
  broadcastAddress: string;
  used: number;
  remaining: number;
  dhcpStart: string;
  dhcpEnd: string;
}

// ==================== Professor Sheet ====================
export interface ProfessorRecord {
  id?: string;
  name: string;
  officeNumber: string;
  vlanId: number;
  labNumber: string;
  email: string;
  ipAddress: string;
  tel: string;
  status: 'Finished' | 'In Progress';
  note: string;
  macAddress: string;
  serialNumber: string;
}

// ==================== WiredMGMT Network Sheet ====================
export interface WiredMgmtRecord {
  id?: string;
  ipAddress: string;
  mark: number; // CIDR
  zone: string;
  host: string;
  computerName: string;
  serviceTag: string;
  username: string;
  password: string;
  caretakers: string;
}

// ==================== AllMGMT Server Sheet ====================
export interface AllMgmtServerRecord {
  id?: string;
  ipAddress: string;
  mark: number; // CIDR
  zone: string;
  computerName: string;
  serviceTag: string;
  user: string;
  password: string;
  caretakers: string;
  isActive: boolean;
  isClosed: boolean;
  isCancelled: boolean;
  hosts: string;
}

// ==================== NEWPublic 72 Sheet ====================
export interface NewPublicRecord {
  id?: string;
  ipAddress: string;
  mark: number; // CIDR
  zone: string;
  host: string;
  refField: string;
  vlan: string;
  serviceTag: string;
  user: string;
  password: string;
  caretakers: string;
}

// ==================== UniFi Network Sheet ====================
export interface UniFiRecord {
  id?: string;
  name: string;
  device: string;
  generation: string;
  speedStandards: string;
  mac: string;
  oldIP: string;
  newIP: string;
  checkChange: boolean;
  remark: string;
}

export interface WebSocketMessage {
  type: 'update' | 'sync' | 'subscribe' | 'unsubscribe';
  payload: any;
  timestamp: string;
}
