import { BaseSheetService } from './base';
import type { VlanRecord } from '../../types';

const SHEET_NAME = process.env.VLAN_SHEET || 'VLAN';

export class VlanService extends BaseSheetService {
  async getAll(): Promise<VlanRecord[]> {
    const { rows } = await this.readSheetWithHeaders(SHEET_NAME);
    return rows.map((r: any) => ({
      id: r.id || String(r.VLAN),
      vlan: Number(r.VLAN) || 0,
      roomId: r.room_id || '',
      name: r.Name || '',
      vlanPlusName: r['VLAN+Name'] || '',
      ipType: (r['IP Type'] as string) === 'Public' ? 'Public' : 'Private',
      networkAddress: r['Network Address'] || '',
      subnet: Number(r.Subnet) || 0,
      gatewayAddress: r['Gateway Address'] || '',
      firstHost: r['First Host'] || '',
      lastHost: r['Last Host'] || '',
      broadcastAddress: r['Broadcast Address'] || '',
      used: Number(r.Used) || 0,
      remaining: Number(r.Remaining) || 0,
      dhcpStart: r['DHCP Start'] || '',
      dhcpEnd: r['DHCP End'] || '',
    }));
  }

  async getById(id: string): Promise<VlanRecord | undefined> {
    const records = await this.getAll();
    return records.find(r => r.id === id);
  }

  async add(record: VlanRecord): Promise<void> {
    const row = [
      record.vlan,
      record.roomId,
      record.name,
      record.vlanPlusName,
      record.ipType,
      record.networkAddress,
      record.subnet,
      record.gatewayAddress,
      record.firstHost,
      record.lastHost,
      record.broadcastAddress,
      record.used,
      record.remaining,
      record.dhcpStart,
      record.dhcpEnd,
    ];
    await this.appendSheet(`${SHEET_NAME}!A:O`, [row]);
  }

  async update(id: string, updates: Partial<VlanRecord>): Promise<void> {
    const records = await this.getAll();
    const idx = records.findIndex(r => r.id === id);
    if (idx === -1) throw new Error(`VLAN ${id} not found`);

    const row = [
      updates.vlan ?? records[idx].vlan,
      updates.roomId ?? records[idx].roomId,
      updates.name ?? records[idx].name,
      updates.vlanPlusName ?? records[idx].vlanPlusName,
      updates.ipType ?? records[idx].ipType,
      updates.networkAddress ?? records[idx].networkAddress,
      updates.subnet ?? records[idx].subnet,
      updates.gatewayAddress ?? records[idx].gatewayAddress,
      updates.firstHost ?? records[idx].firstHost,
      updates.lastHost ?? records[idx].lastHost,
      updates.broadcastAddress ?? records[idx].broadcastAddress,
      updates.used ?? records[idx].used,
      updates.remaining ?? records[idx].remaining,
      updates.dhcpStart ?? records[idx].dhcpStart,
      updates.dhcpEnd ?? records[idx].dhcpEnd,
    ];

    await this.writeSheet(`${SHEET_NAME}!A${idx + 2}:O${idx + 2}`, [row]);
  }

  async filter(filters: Record<string, string>): Promise<VlanRecord[]> {
    const records = await this.getAll();
    return records.filter(r =>
      Object.entries(filters).every(([key, val]) =>
        String((r as any)[key] ?? '').toLowerCase().includes(val.toLowerCase())
      )
    );
  }
}

export const vlanService = new VlanService();
