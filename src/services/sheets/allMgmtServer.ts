import { BaseSheetService } from './base';
import type { AllMgmtServerRecord } from '../../types';

const SHEET_NAME = process.env.ALL_MGMT_SHEET || 'AllMGMT Server';

export class AllMgmtServerService extends BaseSheetService {
  async getAll(): Promise<AllMgmtServerRecord[]> {
    const { rows } = await this.readSheetWithHeaders(SHEET_NAME);
    return rows.map((r: any) => ({
      id: r.id || r['IP Address'],
      ipAddress: r['IP Address'] || '',
      mark: Number(r.MARK) || 0,
      zone: r.ZONE || '',
      computerName: r['Computer Name/VMware'] || '',
      serviceTag: r['Service Tag'] || '',
      user: r.USER || '',
      password: r['Passเครื่อง'] || '',
      caretakers: r['ผู้ดูแลและผู้มีส่วนเกี่ยวข้อง'] || '',
      isActive: (r['ยังเปิดใช้งาน'] as string) === 'true' || false,
      isClosed: (r.ปิด as string) === 'true' || false,
      isCancelled: (r.ยกเลิก as string) === 'true' || false,
      hosts: r.Hosts || '',
    }));
  }

  async getById(id: string): Promise<AllMgmtServerRecord | undefined> {
    const records = await this.getAll();
    return records.find(r => r.id === id);
  }

  async add(record: AllMgmtServerRecord): Promise<void> {
    const row = [
      record.ipAddress,
      record.mark,
      record.zone,
      record.computerName,
      record.serviceTag,
      record.user,
      record.password,
      record.caretakers,
      record.isActive ? 'true' : '',
      record.isClosed ? 'true' : '',
      record.isCancelled ? 'true' : '',
      record.hosts,
    ];
    await this.appendSheet(`${SHEET_NAME}!A:L`, [row]);
  }

  async update(id: string, updates: Partial<AllMgmtServerRecord>): Promise<void> {
    const records = await this.getAll();
    const idx = records.findIndex(r => r.id === id);
    if (idx === -1) throw new Error(`AllMGMT Server ${id} not found`);

    const row = [
      updates.ipAddress ?? records[idx].ipAddress,
      updates.mark ?? records[idx].mark,
      updates.zone ?? records[idx].zone,
      updates.computerName ?? records[idx].computerName,
      updates.serviceTag ?? records[idx].serviceTag,
      updates.user ?? records[idx].user,
      updates.password ?? records[idx].password,
      updates.caretakers ?? records[idx].caretakers,
      (updates.isActive ?? records[idx].isActive) ? 'true' : '',
      (updates.isClosed ?? records[idx].isClosed) ? 'true' : '',
      (updates.isCancelled ?? records[idx].isCancelled) ? 'true' : '',
      updates.hosts ?? records[idx].hosts,
    ];

    await this.writeSheet(`${SHEET_NAME}!A${idx + 2}:L${idx + 2}`, [row]);
  }

  async filter(filters: Record<string, string>): Promise<AllMgmtServerRecord[]> {
    const records = await this.getAll();
    return records.filter(r =>
      Object.entries(filters).every(([key, val]) =>
        String((r as any)[key] ?? '').toLowerCase().includes(val.toLowerCase())
      )
    );
  }
}

export const allMgmtServerService = new AllMgmtServerService();
