import { BaseSheetService } from './base';
import type { ServiceRecord } from '../../types';

const SHEET_NAME = process.env.SERVICES_SHEET || 'Services';

export class ServicesService extends BaseSheetService {
  async getAll(): Promise<ServiceRecord[]> {
    const { rows } = await this.readSheetWithHeaders(SHEET_NAME);
    return rows.map((r: any) => ({
      id: r.id || `${r.Rack}-${r.Device}`,
      rack: r.Rack || '',
      device: r.Device || '',
      serviceType: r['Service Type'] || '',
      managementIP: r['Management IP Ver.100%'] || '',
      vmName: r['VM Name'] || '',
      domainName: r['Domain Name'] || '',
      newVLAN: r['New VLAN'] || '',
      status: (r.Status as string) === 'Active' ? 'Active' : 'Inactive',
      owner: r.Owner || '',
      user: r.User || '',
      credentials: r.Credentials || '',
      note: r.Note || '',
    }));
  }

  async getById(id: string): Promise<ServiceRecord | undefined> {
    const records = await this.getAll();
    return records.find(r => r.id === id);
  }

  async add(record: ServiceRecord): Promise<void> {
    const row = [
      record.rack,
      record.device,
      record.serviceType,
      record.managementIP,
      record.vmName,
      record.domainName,
      record.newVLAN,
      '', // New Private IP (col H)
      '', // New Public IP (col I)
      record.status,
      record.owner,
      record.user,
      record.credentials,
      record.note,
    ];
    await this.appendSheet(`${SHEET_NAME}!A:N`, [row]);
  }

  async update(id: string, updates: Partial<ServiceRecord>): Promise<void> {
    const records = await this.getAll();
    const idx = records.findIndex(r => r.id === id);
    if (idx === -1) throw new Error(`Service ${id} not found`);

    const row = [
      updates.rack ?? records[idx].rack,
      updates.device ?? records[idx].device,
      updates.serviceType ?? records[idx].serviceType,
      updates.managementIP ?? records[idx].managementIP,
      updates.vmName ?? records[idx].vmName,
      updates.domainName ?? records[idx].domainName,
      updates.newVLAN ?? records[idx].newVLAN,
      '', // New Private IP (col H)
      '', // New Public IP (col I)
      updates.status ?? records[idx].status,
      updates.owner ?? records[idx].owner,
      updates.user ?? records[idx].user,
      updates.credentials ?? records[idx].credentials,
      updates.note ?? records[idx].note,
    ];

    await this.writeSheet(`${SHEET_NAME}!A${idx + 2}:N${idx + 2}`, [row]);
  }

  async filter(filters: Record<string, string>): Promise<ServiceRecord[]> {
    const records = await this.getAll();
    return records.filter(r =>
      Object.entries(filters).every(([key, val]) =>
        String((r as any)[key] ?? '').toLowerCase().includes(val.toLowerCase())
      )
    );
  }
}

export const servicesService = new ServicesService();
