import { BaseSheetService } from './base';
import type { ProfessorRecord } from '../../types';

const SHEET_NAME = process.env.PROFESSOR_SHEET || 'Professor';

export class ProfessorService extends BaseSheetService {
  async getAll(): Promise<ProfessorRecord[]> {
    const { rows } = await this.readSheetWithHeaders(SHEET_NAME);
    return rows.map((r: any) => ({
      id: r.id || r.Name,
      name: r.Name || '',
      officeNumber: r['Office Number'] || '',
      vlanId: Number(r['VLAN ID']) || 0,
      labNumber: r['Lab Number'] || '',
      email: r.Email || '',
      ipAddress: r['IP Address'] || '',
      tel: r.Tel || '',
      status: (r.Status as string) === 'Finished' ? 'Finished' : 'In Progress',
      note: r.หมายเหตุ || '',
      macAddress: r['MAC Address'] || '',
      serialNumber: r['Serial Number'] || '',
    }));
  }

  async getById(id: string): Promise<ProfessorRecord | undefined> {
    const records = await this.getAll();
    return records.find(r => r.id === id);
  }

  async add(record: ProfessorRecord): Promise<void> {
    const row = [
      record.name,
      record.officeNumber,
      record.vlanId,
      record.labNumber,
      record.email,
      record.ipAddress,
      record.tel,
      record.status,
      record.note,
      record.macAddress,
      record.serialNumber,
    ];
    await this.appendSheet(`${SHEET_NAME}!A:K`, [row]);
  }

  async update(id: string, updates: Partial<ProfessorRecord>): Promise<void> {
    const records = await this.getAll();
    const idx = records.findIndex(r => r.id === id);
    if (idx === -1) throw new Error(`Professor ${id} not found`);

    const row = [
      updates.name ?? records[idx].name,
      updates.officeNumber ?? records[idx].officeNumber,
      updates.vlanId ?? records[idx].vlanId,
      updates.labNumber ?? records[idx].labNumber,
      updates.email ?? records[idx].email,
      updates.ipAddress ?? records[idx].ipAddress,
      updates.tel ?? records[idx].tel,
      updates.status ?? records[idx].status,
      updates.note ?? records[idx].note,
      updates.macAddress ?? records[idx].macAddress,
      updates.serialNumber ?? records[idx].serialNumber,
    ];

    await this.writeSheet(`${SHEET_NAME}!A${idx + 2}:K${idx + 2}`, [row]);
  }

  async filter(filters: Record<string, string>): Promise<ProfessorRecord[]> {
    const records = await this.getAll();
    return records.filter(r =>
      Object.entries(filters).every(([key, val]) =>
        String((r as any)[key] ?? '').toLowerCase().includes(val.toLowerCase())
      )
    );
  }
}

export const professorService = new ProfessorService();
