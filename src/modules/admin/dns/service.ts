import * as dnsService from '../../../services/dns.service';
import * as daService from '../../../services/directadmin.service';

export abstract class DnsAdminService {
  // ── AD DNS (LDAP-backed) ──
  static getServers() { return dnsService.getAdServers(); }
  static listZones(serverId: string) { return dnsService.listZones(serverId); }
  static listZoneRecords(serverId: string, zoneDn: string) { return dnsService.listZoneRecords(serverId, zoneDn); }
  static getNode(serverId: string, nodeDn: string) { return dnsService.getNode(serverId, nodeDn); }
  static updateRecord(...args: Parameters<typeof dnsService.updateRecord>) { return dnsService.updateRecord(...args); }
  static createRecord(...args: Parameters<typeof dnsService.createRecord>) { return dnsService.createRecord(...args); }
  static deleteRecord(...args: Parameters<typeof dnsService.deleteRecord>) { return dnsService.deleteRecord(...args); }

  // ── DirectAdmin DNS (HTTP API) ──
  static getDirectAdminServers() { return daService.getServers(); }
  static listDirectAdminDomains(serverId: string) { return daService.listDomains(serverId); }
  static addDirectAdminDomain(serverId: string, domain: string) { return daService.addDomain(serverId, domain); }
  static deleteDirectAdminDomain(serverId: string, domain: string) { return daService.deleteDomain(serverId, domain); }
  static listDirectAdminZoneRecords(serverId: string, domain: string) { return daService.listZoneRecords(serverId, domain); }
  static addDirectAdminZoneRecord(...args: Parameters<typeof daService.addZoneRecord>) { return daService.addZoneRecord(...args); }
  static deleteDirectAdminZoneRecord(...args: Parameters<typeof daService.deleteZoneRecord>) { return daService.deleteZoneRecord(...args); }
  static async editDirectAdminZoneRecord(
    serverId: string, domain: string,
    oldType: string, oldName: string, oldValue: string, oldPriority?: number,
    newType: string = oldType, newName: string = oldName, newValue: string = oldValue, newTtl: number = 14400, newPriority?: number,
  ) {
    await daService.deleteZoneRecord(serverId, domain, oldType, oldName, oldValue, oldPriority);
    return daService.addZoneRecord(serverId, domain, newType, newName, newValue, newTtl, newPriority);
  }
}
