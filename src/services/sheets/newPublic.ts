import { BaseSheetService } from './base';
import type { NewPublicRecord } from '../../types';

const SHEET_NAME = process.env.NEW_PUBLIC_SHEET || 'NEWPublic 72';

export class NewPublicService extends BaseSheetService {
  async getAll(): Promise<NewPublicRecord[]> {
    const { rows } = await this.readSheetWithHeaders(SHEET_NAME);
    return rows.map((r: any) => ({
      id: r.id || r['IP Address'],
      ipAddress: r['IP Address'] || '',
      mark: Number(r.MARK) || 0,
      zone: r.ZONE || '',
      host: r.Host || '',
      refField: r['#REF!'] || '',
      vlan: r.VLAN || '',
      serviceTag: r['Service Tag'] || '',
      user: r.USER || '',
      password: r['Passเครื่อง'] || '',
      caretakers: r['ผู้ดูแลและผู้มีส่วนเกี่ยวข้อง'] || '',
    }));
  }

  async getById(id: string): Promise<NewPublicRecord | undefined> {
    const records = await this.getAll();
    return records.find(r => r.id === id);
  }

  async add(record: NewPublicRecord): Promise<void> {
    const row = [
      record.ipAddress,
      record.mark,
      record.zone,
      record.host,
      record.refField,
      record.vlan,
      record.serviceTag,
      record.user,
      record.password,
      record.caretakers,
    ];
    await this.appendSheet(`${SHEET_NAME}!A:J`, [row]);
  }

  async update(id: string, updates: Partial<NewPublicRecord>): Promise<void> {
    const records = await this.getAll();
    const idx = records.findIndex(r => r.id === id);
    if (idx === -1) throw new Error(`NEWPublic ${id} not found`);

    const row = [
      updates.ipAddress ?? records[idx].ipAddress,
      updates.mark ?? records[idx].mark,
      updates.zone ?? records[idx].zone,
      updates.host ?? records[idx].host,
      updates.refField ?? records[idx].refField,
      updates.vlan ?? records[idx].vlan,
      updates.serviceTag ?? records[idx].serviceTag,
      updates.user ?? records[idx].user,
      updates.password ?? records[idx].password,
      updates.caretakers ?? records[idx].caretakers,
    ];

    await this.writeSheet(`${SHEET_NAME}!A${idx + 2}:J${idx + 2}`, [row]);
  }

  async filter(filters: Record<string, string>): Promise<NewPublicRecord[]> {
    const records = await this.getAll();
    return records.filter(r =>
      Object.entries(filters).every(([key, val]) =>
        String((r as any)[key] ?? '').toLowerCase().includes(val.toLowerCase())
      )
    );
  }
}

export const newPublicService = new NewPublicService();
