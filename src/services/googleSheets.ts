const { google } = require('googleapis');
import type { NetworkNode, NetworkEdge, NetworkMetric, Device } from '../types';

const spreadsheetId = process.env.GOOGLE_SHEETS_ID!;
const keyFile = './src/services/google.json';

const devicesSheetName = process.env.DEVICES_SHEET || 'Device';

// Initialize auth
const auth = new google.auth.GoogleAuth({
  keyFile: keyFile,
  scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});

export class GoogleSheetsService {
  private sheets: any;

  constructor() {
    this.sheets = google.sheets({ version: 'v4', auth });
    console.log('Google Sheets service initialized');
  }

  // Helper function to read data from a sheet Ps. range = sheet name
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

  async getDevices(): Promise<Device[]> {
    try {
      console.log(`Reading from sheet: ${devicesSheetName}`);
      const rows = await this.readSheet(devicesSheetName);

      if (rows.length < 2) {
        console.warn(`Sheet "${devicesSheetName}" is empty`);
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
          rack: rowObj['Location + Rack '] || '',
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
      console.error('Error fetching devices:', error);
      return [];
    }
  }

  async addDevice(device: Device): Promise<void> {
    try {
      console.log(`Adding device: ${device.deviceName}`);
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
      console.log(`Device ${device.deviceName} added successfully`);
    } catch (error) {
      console.error('Error adding device:', error);
      throw error;
    }
  }

  async updateDevice(deviceId: string, updates: Partial<Device>): Promise<void> {
    try {
      console.log(`Updating device: ${deviceId}`);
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
      console.log(`Device ${deviceId} updated successfully`);
    } catch (error) {
      console.error('Error updating device:', error);
      throw error;
    }
  }
}

// Singleton instance
export const sheetsService = new GoogleSheetsService();
