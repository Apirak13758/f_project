import { google } from 'googleapis';

const spreadsheetId = process.env.GOOGLE_SHEETS_ID!;
const keyFile = './src/services/google.json';

// Initialize auth
const auth = new google.auth.GoogleAuth({
  keyFile: keyFile,
  scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});

export class BaseSheetService {
  protected sheets: any;

  constructor() {
    this.sheets = google.sheets({ version: 'v4', auth });
  }

  // Helper function to read data from a sheet
  protected async readSheet(range: string): Promise<any[][]> {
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
  protected async writeSheet(range: string, values: any[][]): Promise<any> {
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
  protected async appendSheet(range: string, values: any[][]): Promise<any> {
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

  // Generic read with header mapping
  protected async readSheetWithHeaders<T>(sheetName: string): Promise<{ headers: string[]; rows: T[] }> {
    const rows = await this.readSheet(sheetName);
    if (rows.length < 2) {
      return { headers: [], rows: [] };
    }
    const headers = rows[0];
    const dataRows = rows.slice(1);

    const mappedRows = dataRows.map((row, idx) => {
      const rowObj = headers.reduce((acc: any, header: string, i: number) => {
        acc[header] = row[i];
        return acc;
      }, {});
      (rowObj as any)._index = idx + 2; // 1-indexed, row 1 is header
      return rowObj as T;
    });

    return { headers, rows: mappedRows };
  }
}
