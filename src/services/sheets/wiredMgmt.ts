import { BaseSheetService } from './base';
import type { WiredMgmtRecord } from '../../types';

const SHEET_NAME = process.env.WIRED_MGMT_SHEET || 'WiredMGMT Network';

export class WiredMgmtService extends BaseSheetService {
  async getAll(): Promise<WiredMgmtRecord[]> {
    const { rows } = await this.readSheetWithHeaders(SHEET_NAME);
    return rows.map((r: any) => ({
      id: r.id || r['IP Address'],
      ipAddress: r['IP Address'] || '',
      mark: Number(r.MARK) || 0,
      zone: r.ZONE || '',
      host: r.Host || '',
      computerName: r['Computer Name/VMware'] || '',
      serviceTag: r['Service Tag'] || '',
      username: r.Username || '',
      password: r.Password || '',
      caretakers: r['ผู้ดูแลและผู้มีส่วนเกี่ยวข้อง'] || '',
    }));
  }

  async getById(id: string): Promise<WiredMgmtRecord | undefined> {
    const records = await this.getAll();
    return records.find(r => r.id === id);
  }

  async add(record: WiredMgmtRecord): Promise<void> {
    const row = [
      record.ipAddress,
      record.mark,
      record.zone,
      record.host,
      record.computerName,
      record.serviceTag,
      record.username,
      record.password,
      record.caretakers,
    ];
    await this.appendSheet(`${SHEET_NAME}!A:I`, [row]);
  }

  async update(id: string, updates: Partial<WiredMgmtRecord>): Promise<void> {
    const records = await this.getAll();
    const idx = records.findIndex(r => r.id === id);
    if (idx === -1) throw new Error(`WiredMGMT ${id} not found`);

    const row = [
      updates.ipAddress ?? records[idx].ipAddress,
      updates.mark ?? records[idx].mark,
      updates.zone ?? records[idx].zone,
      updates.host ?? records[idx].host,
      updates.computerName ?? records[idx].computerName,
      updates.serviceTag ?? records[idx].serviceTag,
      updates.username ?? records[idx].username,
      updates.password ?? records[idx].password,
      updates.caretakers ?? records[idx].caretakers,
    ];

    await this.writeSheet(`${SHEET_NAME}!A${idx + 2}:I${idx + 2}`, [row]);
  }

  async filter(filters: Record<string, string>): Promise<WiredMgmtRecord[]> {
    const records = await this.getAll();
    return records.filter(r =>
      Object.entries(filters).every(([key, val]) =>
        String((r as any)[key] ?? '').toLowerCase().includes(val.toLowerCase())
      )
    );
  }
}

export const wiredMgmtService = new WiredMgmtService();
