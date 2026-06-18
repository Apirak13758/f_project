import * as dnsService from '../../../services/dns.service';

/**
 * DNS admin service — thin typed delegation layer over dns.service.ts.
 * Abstract class with static methods: no HTTP coupling, matches LdapAdminService style.
 */
export abstract class DnsAdminService {
  static getServers() { return dnsService.getAdServers(); }
  static listZones(serverId: string) { return dnsService.listZones(serverId); }
  static listZoneRecords(serverId: string, zoneDn: string) { return dnsService.listZoneRecords(serverId, zoneDn); }
  static getNode(serverId: string, nodeDn: string) { return dnsService.getNode(serverId, nodeDn); }

  static updateRecord(...args: Parameters<typeof dnsService.updateRecord>) {
    return dnsService.updateRecord(...args);
  }
  static createRecord(...args: Parameters<typeof dnsService.createRecord>) {
    return dnsService.createRecord(...args);
  }
  static deleteRecord(...args: Parameters<typeof dnsService.deleteRecord>) {
    return dnsService.deleteRecord(...args);
  }
}
