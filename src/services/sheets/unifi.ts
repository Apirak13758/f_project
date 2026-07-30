import { BaseSheetService } from './base';
import type { UniFiRecord } from '../../types';

const SHEET_NAME = process.env.UNIFI_SHEET || 'UniFi_Network';

export class UniFiService extends BaseSheetService {
  async getAll(): Promise<UniFiRecord[]> {
    const { rows } = await this.readSheetWithHeaders(SHEET_NAME);
    return rows.map((r: any) => ({
      id: r.id || r.Name,
      name: r.Name || '',
      device: r.Device || '',
      generation: r.Generation || '',
      speedStandards: r['Speed Standards'] || '',
      mac: r.MAC || '',
      oldIP: r['Old IP'] || '',
      newIP: r['New IP'] || '',
      checkChange: (r['Check Change'] as string) === 'true',
      remark: r.Remark || '',
    }));
  }

  async getById(id: string): Promise<UniFiRecord | undefined> {
    const records = await this.getAll();
    return records.find(r => r.id === id);
  }

  async add(record: UniFiRecord): Promise<void> {
    const row = [
      record.name,
      record.device,
      record.generation,
      record.speedStandards,
      record.mac,
      record.oldIP,
      record.newIP,
      record.checkChange ? 'true' : '',
      record.remark,
    ];
    await this.appendSheet(`${SHEET_NAME}!A:I`, [row]);
  }

  async update(id: string, updates: Partial<UniFiRecord>): Promise<void> {
    const records = await this.getAll();
    const idx = records.findIndex(r => r.id === id);
    if (idx === -1) throw new Error(`UniFi ${id} not found`);

    const row = [
      updates.name ?? records[idx].name,
      updates.device ?? records[idx].device,
      updates.generation ?? records[idx].generation,
      updates.speedStandards ?? records[idx].speedStandards,
      updates.mac ?? records[idx].mac,
      updates.oldIP ?? records[idx].oldIP,
      updates.newIP ?? records[idx].newIP,
      (updates.checkChange ?? records[idx].checkChange) ? 'true' : '',
      updates.remark ?? records[idx].remark,
    ];

    await this.writeSheet(`${SHEET_NAME}!A${idx + 2}:I${idx + 2}`, [row]);
  }

  async filter(filters: Record<string, string>): Promise<UniFiRecord[]> {
    const records = await this.getAll();
    return records.filter(r =>
      Object.entries(filters).every(([key, val]) =>
        String((r as any)[key] ?? '').toLowerCase().includes(val.toLowerCase())
      )
    );
  }
}

export const unifiService = new UniFiService();
