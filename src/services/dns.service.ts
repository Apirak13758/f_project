// ── AD DNS management over LDAP ──
//
// AD-integrated DNS zones live in the same LDAP directory as the rest of
// Active Directory, under the DomainDnsZones (or legacy CN=System) naming
// context. This file reuses the existing LDAP server registry/connection
// helpers from ldap.service.ts and adds DNS-zone/record specific reads and
// writes on top, using the binary codec in dns.codec.ts.
//
// IMPORTANT — write operations here require the bound account to be a
// member of `DnsAdmins` (or Domain Admins). The account currently used for
// the rest of the app's LDAP features was provisioned for the Users/Service
// Accounts OU and will likely get "insufficient access" (LDAP code 50) on
// any /record/* write until a domain admin grants that membership. Listing
// zones/records works today regardless.
import { Change, Attribute } from 'ldapts';
import { getServerById, withLdapClient, getServers as getAllLdapServers, ldapErrorMessage } from './ldap.service';
import { decodeDnsRecord, encodeDnsRecord, buildUpdatedRecord, type EncodeDnsRecordInput } from './dns.codec';
import type { DnsZoneSummary, DnsNodeSummary, DnsOperationResult, WireDnsRecord } from '../models/dns.model';

export { ldapErrorMessage };

const EPOCH_DIFF_HOURS = 3234576; // hours between 1601-01-01 and 1970-01-01

function nowAsDnsTimeStamp(): number {
  return Math.floor(Date.now() / 1000 / 3600) + EPOCH_DIFF_HOURS;
}

/** Extract the value of the leftmost RDN in a DN, e.g. "DC=foo,DC=bar" -> "foo". */
function leadingRdnValue(dn: string): string {
  const match = dn.match(/^[^=]+=([^,]+)/);
  return match ? match[1] : dn;
}

function requireAdServer(serverId: string) {
  const server = getServerById(serverId);
  if (!server) throw new Error(`LDAP server not found: ${serverId}`);
  if (server.directoryType !== 'ad') throw new Error('DNS management is only supported for Active Directory servers');
  return server;
}

/** AD-integrated DNS zone containers, newest layout first, legacy fallback second. */
function dnsZoneContainerBases(baseDn: string): string[] {
  return [
    `CN=MicrosoftDNS,DC=DomainDnsZones,${baseDn}`,
    `CN=MicrosoftDNS,CN=System,${baseDn}`,
  ];
}

function mkDnsRecordChange(operation: 'add' | 'delete' | 'replace', value: Buffer): Change {
  return new Change({ operation, modification: new Attribute({ type: 'dnsRecord', values: [value] }) });
}

// `raw` (a Buffer) is dropped before this travels over HTTP — JSON serializes
// Buffers as a bulky { type: 'Buffer', data: [...] } object, and `rawHex` is
// the field the frontend actually needs (used as the opaque value to send
// back for update/delete).
function decodeNodeRecords(rawValues: unknown): WireDnsRecord[] {
  const arr = Array.isArray(rawValues) ? rawValues : rawValues ? [rawValues] : [];
  const decoded: WireDnsRecord[] = [];
  for (const v of arr) {
    if (!Buffer.isBuffer(v)) continue;
    try {
      const { raw, ...wire } = decodeDnsRecord(v);
      decoded.push(wire);
    } catch {
      // Skip records we fail to parse rather than fail the whole node.
    }
  }
  return decoded;
}

// ── Public API ──

/** AD servers only — DNS-over-LDAP doesn't apply to the OpenLDAP (Events) server. */
export function getAdServers() {
  return getAllLdapServers().filter(s => s.directoryType === 'ad');
}

export async function listZones(serverId: string): Promise<DnsZoneSummary[]> {
  const server = requireAdServer(serverId);

  return withLdapClient(server, async (client) => {
    for (const base of dnsZoneContainerBases(server.baseDn)) {
      try {
        const result = await client.search(base, {
          scope: 'one',
          filter: '(objectClass=dnsZone)',
          attributes: ['dc', 'name'],
        });
        if (result.searchEntries.length > 0) {
          return result.searchEntries.map(entry => ({
            dn: entry.dn,
            name: String(entry.dc || entry.name || leadingRdnValue(entry.dn)),
          }));
        }
      } catch {
        // Container may not exist on this AD forest — try the next candidate base.
      }
    }
    return [];
  });
}

export async function listZoneRecords(serverId: string, zoneDn: string): Promise<DnsNodeSummary[]> {
  const server = requireAdServer(serverId);

  return withLdapClient(server, async (client) => {
    const result = await client.search(zoneDn, {
      scope: 'one',
      filter: '(objectClass=dnsNode)',
      attributes: ['dc', 'dnsRecord'],
      paged: { pageSize: 1000 },
    });

    return result.searchEntries.map(entry => ({
      dn: entry.dn,
      name: String(entry.dc || leadingRdnValue(entry.dn)),
      records: decodeNodeRecords(entry.dnsRecord),
    }));
  });
}

export async function getNode(serverId: string, nodeDn: string): Promise<DnsNodeSummary | null> {
  const server = requireAdServer(serverId);

  return withLdapClient(server, async (client) => {
    const result = await client.search(nodeDn, {
      scope: 'base',
      filter: '(objectClass=dnsNode)',
      attributes: ['dc', 'dnsRecord'],
    });
    if (result.searchEntries.length === 0) return null;
    const entry = result.searchEntries[0];
    return {
      dn: entry.dn,
      name: String(entry.dc || leadingRdnValue(entry.dn)),
      records: decodeNodeRecords(entry.dnsRecord),
    };
  });
}

/** Replace one existing dnsRecord value with a new one (delete old + add new in one modify). */
export async function updateRecord(
  serverId: string,
  nodeDn: string,
  oldRecordHex: string,
  newRecord: EncodeDnsRecordInput
): Promise<DnsOperationResult> {
  const server = requireAdServer(serverId);
  const oldBuf = Buffer.from(oldRecordHex, 'hex');
  // Preserve the old record's header (rank/version/flags/serial/timeStamp) —
  // the UI only sends {ttlSeconds, data}, see buildUpdatedRecord's doc comment.
  const newBuf = buildUpdatedRecord(oldBuf, newRecord);

  return withLdapClient(server, async (client) => {
    await client.modify(nodeDn, [
      mkDnsRecordChange('delete', oldBuf),
      mkDnsRecordChange('add', newBuf),
    ]);
    return { success: true, message: 'อัปเดต DNS record สำเร็จ (รอ DNS Server sync ~3 นาที)' };
  });
}

/** Create a new record. Creates the dnsNode if it doesn't exist yet, otherwise adds a value to it. */
export async function createRecord(
  serverId: string,
  zoneDn: string,
  name: string,
  record: EncodeDnsRecordInput
): Promise<DnsOperationResult> {
  const server = requireAdServer(serverId);
  const nodeDn = `DC=${name},${zoneDn}`;
  const buf = encodeDnsRecord(record);

  return withLdapClient(server, async (client) => {
    try {
      await client.add(nodeDn, { objectClass: ['top', 'dnsNode'], dnsRecord: [buf] });
    } catch (err: any) {
      // Code 68 = entryAlreadyExists — node already has other records, add this one to it.
      if (err.message?.includes('68') || err.message?.toLowerCase().includes('already exists')) {
        await client.modify(nodeDn, [mkDnsRecordChange('add', buf)]);
      } else {
        throw err;
      }
    }
    return { success: true, message: `สร้าง DNS record "${name}" สำเร็จ (รอ DNS Server sync ~3 นาที)` };
  });
}

/**
 * Delete a single record value. If it's the last record on the node, tombstone
 * the node (dnsTombstoned=TRUE + a type-0 marker record) instead of a raw LDAP
 * delete — a raw delete desyncs the DNS server, which expects tombstones.
 */
export async function deleteRecord(
  serverId: string,
  nodeDn: string,
  recordHex: string
): Promise<DnsOperationResult> {
  const server = requireAdServer(serverId);
  const targetBuf = Buffer.from(recordHex, 'hex');

  return withLdapClient(server, async (client) => {
    const result = await client.search(nodeDn, {
      scope: 'base',
      filter: '(objectClass=dnsNode)',
      attributes: ['dnsRecord'],
    });
    if (result.searchEntries.length === 0) throw new Error(`ไม่พบ DNS node: ${nodeDn}`);
    const raw = result.searchEntries[0].dnsRecord;
    const remaining = Array.isArray(raw) ? raw.length : raw ? 1 : 0;

    if (remaining > 1) {
      await client.modify(nodeDn, [mkDnsRecordChange('delete', targetBuf)]);
      return { success: true, message: 'ลบ DNS record สำเร็จ (รอ DNS Server sync ~3 นาที)' };
    }

    // Last record on the node — tombstone instead of deleting the node.
    const tombstone = Buffer.alloc(24); // header only, DataLength=0, Type=0
    tombstone.writeUInt8(5, 4); // version
    tombstone.writeUInt32LE(nowAsDnsTimeStamp(), 20);

    await client.modify(nodeDn, [
      mkDnsRecordChange('replace', tombstone),
      new Change({ operation: 'replace', modification: new Attribute({ type: 'dnsTombstoned', values: ['TRUE'] }) }),
    ]);
    return { success: true, message: 'ลบ DNS record สุดท้ายของ node สำเร็จ — node ถูก tombstone (รอ DNS Server sync ~3 นาที)' };
  });
}
