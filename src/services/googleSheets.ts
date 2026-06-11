const { google } = require('googleapis');
import type { NetworkNode, NetworkEdge, NetworkMetric, Device } from '../types';

const spreadsheetId = process.env.GOOGLE_SHEETS_ID!;
const keyFile = './src/services/google.json';

const nodesSheetName = process.env.NODES_SHEET || 'Nodes';
const edgesSheetName = process.env.EDGES_SHEET || 'Edges';
const metricsSheetName = process.env.METRICS_SHEET || 'Metrics';
const devicesSheetName = process.env.DEVICES_SHEET || 'Devices';

// Initialize auth
const auth = new google.auth.GoogleAuth({
  keyFile: keyFile,
  scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});

export class GoogleSheetsService {
  private sheets: any;

  constructor() {
    this.sheets = google.sheets({ version: 'v4', auth });
    console.log('✓ Google Sheets service initialized');
  }

  // Helper function to read data from a sheet
  private async readSheet(range: string): Promise<any[][]> {
    try {
      const response = await this.sheets.spreadsheets.values.get({
        spreadsheetId,
        range,
      });
      return response.data.values || [];
    } catch (error) {
      console.error(`Error reading sheet ${range}:`, error);
      throw error;
    }
  }

  // Helper function to write data to a sheet
  private async writeSheet(range: string, values: any[][]): Promise<any> {
    try {
      const resource = { values };
      const response = await this.sheets.spreadsheets.values.update({
        spreadsheetId,
        range,
        valueInputOption: 'USER_ENTERED',
        resource,
      });
      return response;
    } catch (error) {
      console.error(`Error writing to sheet ${range}:`, error);
      throw error;
    }
  }

  // Helper function to append data to a sheet
  private async appendSheet(range: string, values: any[][]): Promise<any> {
    try {
      const resource = { values };
      const response = await this.sheets.spreadsheets.values.append({
        spreadsheetId,
        range,
        valueInputOption: 'USER_ENTERED',
        resource,
      });
      return response;
    } catch (error) {
      console.error(`Error appending to sheet ${range}:`, error);
      throw error;
    }
  }

  async getNodes(): Promise<NetworkNode[]> {
    try {
      console.log(`📖 Reading from sheet: ${nodesSheetName}`);
      const rows = await this.readSheet(nodesSheetName);
      
      if (rows.length < 2) {
        console.warn(`⚠️  Sheet "${nodesSheetName}" is empty`);
        return [];
      }

      const headers = rows[0];
      const dataRows = rows.slice(1);

      return dataRows.map((row) => {
        const rowObj = headers.reduce((acc: any, header: string, idx: number) => {
          acc[header] = row[idx];
          return acc;
        }, {});

        return {
          id: rowObj['id'] || rowObj['ID'] || '',
          label: rowObj['label'] || rowObj['Label'] || '',
          nodeType: rowObj['nodeType'] || rowObj['NodeType'] || 'default',
          status: rowObj['status'] || rowObj['Status'] || 'active',
          x: parseFloat(rowObj['x'] || rowObj['X'] || '0'),
          y: parseFloat(rowObj['y'] || rowObj['Y'] || '0'),
          metadata: {
            description: rowObj['description'] || rowObj['Description'],
            customField: rowObj['customField'],
          },
        };
      });
    } catch (error) {
      console.error('❌ Error fetching nodes:', error);
      return [];
    }
  }

  async getEdges(): Promise<NetworkEdge[]> {
    try {
      console.log(`📖 Reading from sheet: ${edgesSheetName}`);
      const rows = await this.readSheet(edgesSheetName);

      if (rows.length < 2) {
        console.warn(`⚠️  Sheet "${edgesSheetName}" is empty`);
        return [];
      }

      const headers = rows[0];
      const dataRows = rows.slice(1);

      return dataRows.map((row) => {
        const rowObj = headers.reduce((acc: any, header: string, idx: number) => {
          acc[header] = row[idx];
          return acc;
        }, {});

        return {
          id: rowObj['id'] || rowObj['ID'] || '',
          source: rowObj['source'] || rowObj['Source'] || '',
          target: rowObj['target'] || rowObj['Target'] || '',
          label: rowObj['label'] || rowObj['Label'],
          weight: parseFloat(rowObj['weight'] || rowObj['Weight'] || '1'),
          edgeType: rowObj['edgeType'] || rowObj['EdgeType'] || 'default',
          metadata: {
            description: rowObj['description'] || rowObj['Description'],
          },
        };
      });
    } catch (error) {
      console.error('❌ Error fetching edges:', error);
      return [];
    }
  }

  async getMetrics(): Promise<NetworkMetric[]> {
    try {
      console.log(`📖 Reading from sheet: ${metricsSheetName}`);
      const rows = await this.readSheet(metricsSheetName);

      if (rows.length < 2) {
        console.warn(`⚠️  Sheet "${metricsSheetName}" is empty`);
        return [];
      }

      const headers = rows[0];
      const dataRows = rows.slice(1);

      return dataRows.map((row) => {
        const rowObj = headers.reduce((acc: any, header: string, idx: number) => {
          acc[header] = row[idx];
          return acc;
        }, {});

        return {
          id: rowObj['id'] || rowObj['ID'] || '',
          timestamp: rowObj['timestamp'] || rowObj['Timestamp'] || new Date().toISOString(),
          nodeId: rowObj['nodeId'] || rowObj['NodeId'] || '',
          metricName: rowObj['metricName'] || rowObj['MetricName'] || '',
          value: rowObj['value'] || rowObj['Value'] || 0,
          unit: rowObj['unit'] || rowObj['Unit'],
        };
      });
    } catch (error) {
      console.error('❌ Error fetching metrics:', error);
      return [];
    }
  }

  async getDevices(): Promise<Device[]> {
    try {
      console.log(`📖 Reading from sheet: ${devicesSheetName}`);
      const rows = await this.readSheet(devicesSheetName);

      if (rows.length < 2) {
        console.warn(`⚠️  Sheet "${devicesSheetName}" is empty`);
        return [];
      }

      const headers = rows[0];
      const dataRows = rows.slice(1);

      return dataRows.map((row) => {
        const rowObj = headers.reduce((acc: any, header: string, idx: number) => {
          acc[header] = row[idx];
          return acc;
        }, {});

        return {
          id: rowObj['id'] || rowObj['ID'] || `${rowObj['Rack']}-${rowObj['Device Name']}`,
          rack: rowObj['Rack'] || '',
          vendor: rowObj['Vendor'] || '',
          deviceType: rowObj['Device Type'] || '',
          deviceName: rowObj['Device Name'] || '',
          rackName: rowObj['Rack+Name'] || '',
          description: rowObj['Description'] || '',
          deviceDetailIPType: rowObj['Device Detail IP Type'] || '',
          deviceDetail: rowObj['Device Detail'] || '',
          status: rowObj['Status'] || 'Active',
          vlan: rowObj['VLAN'] || '',
          typeOfIP: rowObj['Type of IP'] || '',
          accessIP: rowObj['Access IP'] || '',
          accessType: rowObj['Access Type'],
          assetNumber: rowObj['Asset Number'],
          serialNumber: rowObj['Serial Number'],
          credentialHint: rowObj['Credential Hint'],
          notes: rowObj['หมายเหตุ'] || rowObj['Notes'],
        };
      });
    } catch (error) {
      console.error('❌ Error fetching devices:', error);
      return [];
    }
  }

  async addNode(node: NetworkNode): Promise<void> {
    try {
      console.log(`📝 Adding node: ${node.id}`);
      const row = [
        node.id,
        node.label,
        node.nodeType,
        node.status,
        node.x || 0,
        node.y || 0,
        node.metadata?.description || '',
        node.metadata?.customField || '',
      ];
      await this.appendSheet(`${nodesSheetName}!A:H`, [row]);
      console.log(`✓ Node ${node.id} added successfully`);
    } catch (error) {
      console.error('❌ Error adding node:', error);
      throw error;
    }
  }

  async addEdge(edge: NetworkEdge): Promise<void> {
    try {
      console.log(`📝 Adding edge: ${edge.id}`);
      const row = [
        edge.id,
        edge.source,
        edge.target,
        edge.label || '',
        edge.weight || 1,
        edge.edgeType || 'default',
        edge.metadata?.description || '',
      ];
      await this.appendSheet(`${edgesSheetName}!A:G`, [row]);
      console.log(`✓ Edge ${edge.id} added successfully`);
    } catch (error) {
      console.error('❌ Error adding edge:', error);
      throw error;
    }
  }

  async addMetric(metric: NetworkMetric): Promise<void> {
    try {
      console.log(`📝 Adding metric: ${metric.id}`);
      const row = [
        metric.id,
        metric.timestamp,
        metric.nodeId,
        metric.metricName,
        metric.value,
        metric.unit || '',
      ];
      await this.appendSheet(`${metricsSheetName}!A:F`, [row]);
      console.log(`✓ Metric ${metric.id} added successfully`);
    } catch (error) {
      console.error('❌ Error adding metric:', error);
      throw error;
    }
  }

  async addDevice(device: Device): Promise<void> {
    try {
      console.log(`📝 Adding device: ${device.deviceName}`);
      const row = [
        device.rack,
        device.vendor,
        device.deviceType,
        device.deviceName,
        device.rackName,
        device.description,
        device.deviceDetailIPType,
        device.deviceDetail,
        device.status,
        device.vlan,
        device.typeOfIP,
        device.accessIP,
        device.accessType || '',
        device.assetNumber || '',
        device.serialNumber || '',
        device.credentialHint || '',
        device.notes || '',
      ];
      await this.appendSheet(`${devicesSheetName}!A:Q`, [row]);
      console.log(`✓ Device ${device.deviceName} added successfully`);
    } catch (error) {
      console.error('❌ Error adding device:', error);
      throw error;
    }
  }

  async updateNode(nodeId: string, updates: Partial<NetworkNode>): Promise<void> {
    try {
      console.log(`🔄 Updating node: ${nodeId}`);
      const nodes = await this.getNodes();
      const nodeIndex = nodes.findIndex((n) => n.id === nodeId);

      if (nodeIndex === -1) {
        throw new Error(`Node ${nodeId} not found`);
      }

      const updatedNode = { ...nodes[nodeIndex], ...updates };
      const row = [
        updatedNode.id,
        updatedNode.label,
        updatedNode.nodeType,
        updatedNode.status,
        updatedNode.x || 0,
        updatedNode.y || 0,
        updatedNode.metadata?.description || '',
        updatedNode.metadata?.customField || '',
      ];

      await this.writeSheet(`${nodesSheetName}!A${nodeIndex + 2}:H${nodeIndex + 2}`, [row]);
      console.log(`✓ Node ${nodeId} updated successfully`);
    } catch (error) {
      console.error('❌ Error updating node:', error);
      throw error;
    }
  }

  async updateDevice(deviceId: string, updates: Partial<Device>): Promise<void> {
    try {
      console.log(`🔄 Updating device: ${deviceId}`);
      const devices = await this.getDevices();
      const deviceIndex = devices.findIndex((d) => d.id === deviceId);

      if (deviceIndex === -1) {
        throw new Error(`Device ${deviceId} not found`);
      }

      const updatedDevice = { ...devices[deviceIndex], ...updates };
      const row = [
        updatedDevice.rack,
        updatedDevice.vendor,
        updatedDevice.deviceType,
        updatedDevice.deviceName,
        updatedDevice.rackName,
        updatedDevice.description,
        updatedDevice.deviceDetailIPType,
        updatedDevice.deviceDetail,
        updatedDevice.status,
        updatedDevice.vlan,
        updatedDevice.typeOfIP,
        updatedDevice.accessIP,
        updatedDevice.accessType || '',
        updatedDevice.assetNumber || '',
        updatedDevice.serialNumber || '',
        updatedDevice.credentialHint || '',
        updatedDevice.notes || '',
      ];

      await this.writeSheet(`${devicesSheetName}!A${deviceIndex + 2}:Q${deviceIndex + 2}`, [row]);
      console.log(`✓ Device ${deviceId} updated successfully`);
    } catch (error) {
      console.error('❌ Error updating device:', error);
      throw error;
    }
  }
}

// Singleton instance
export const sheetsService = new GoogleSheetsService();
