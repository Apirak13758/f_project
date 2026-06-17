// ── AD DNS (MS-DNSP over LDAP) Models ──
//
// AD-integrated DNS zones are stored in the LDAP DomainDnsZones/ForestDnsZones
// partition as `dnsZone` containers full of `dnsNode` entries. Each `dnsNode`
// holds one or more `dnsRecord` attribute values — raw binary blobs in the
// MS-DNSP DNS_RPC_RECORD wire format (same format used by adidnsdump/impacket).
// Field layout below was verified against live SOA/A records (see dns.codec.ts).

// ── Supported record type IDs (standard DNS RR type numbers) ──
export const DNS_RECORD_TYPE = {
  A: 1,
  NS: 2,
  CNAME: 5,
  SOA: 6,
  PTR: 12,
  MX: 15,
  TXT: 16,
  AAAA: 28,
  SRV: 33,
} as const;

export type DnsRecordTypeName = keyof typeof DNS_RECORD_TYPE;

// ── Decoded record payloads, one per supported type ──
export interface DnsRecordDataA { address: string }
export interface DnsRecordDataAAAA { address: string }
export interface DnsRecordDataCNAME { target: string }
export interface DnsRecordDataNS { target: string }
export interface DnsRecordDataPTR { target: string }
export interface DnsRecordDataMX { preference: number; exchange: string }
export interface DnsRecordDataSRV { priority: number; weight: number; port: number; target: string }
export interface DnsRecordDataTXT { strings: string[] }
export interface DnsRecordDataSOA {
  serial: number;
  refresh: number;
  retry: number;
  expire: number;
  minimumTtl: number;
  primaryServer: string;
  zoneAdminEmail: string;
}
export interface DnsRecordDataUnknown { typeId: number; raw: string /* hex */ }

export type DnsRecordData =
  | ({ type: 'A' } & DnsRecordDataA)
  | ({ type: 'AAAA' } & DnsRecordDataAAAA)
  | ({ type: 'CNAME' } & DnsRecordDataCNAME)
  | ({ type: 'NS' } & DnsRecordDataNS)
  | ({ type: 'PTR' } & DnsRecordDataPTR)
  | ({ type: 'MX' } & DnsRecordDataMX)
  | ({ type: 'SRV' } & DnsRecordDataSRV)
  | ({ type: 'TXT' } & DnsRecordDataTXT)
  | ({ type: 'SOA' } & DnsRecordDataSOA)
  | ({ type: 'UNKNOWN' } & DnsRecordDataUnknown);

/** A fully decoded DNS_RPC_RECORD: header fields + typed payload. */
export interface DecodedDnsRecord {
  /** Raw bytes, kept so we can issue a precise LDAP `delete` of this exact value. */
  raw: Buffer;
  /** Same bytes as hex — what travels over HTTP/JSON (Buffer doesn't serialize cleanly). */
  rawHex: string;
  version: number;
  rank: number;
  flags: number;
  serial: number;
  ttlSeconds: number;
  timeStamp: number;
  data: DnsRecordData;
}

/** Input shape for creating/updating a record — header fields default sensibly if omitted. */
export interface DnsRecordInput {
  ttlSeconds: number;
  data: DnsRecordData;
}

// ── Zone / Node listing ──
export interface DnsZoneSummary {
  dn: string;
  name: string;
}

/** The shape that actually travels over HTTP — `raw` (a Buffer) is dropped, see dns.service.ts. */
export type WireDnsRecord = Omit<DecodedDnsRecord, 'raw'>;

export interface DnsNodeSummary {
  dn: string;
  /** "@" for the zone apex node */
  name: string;
  records: WireDnsRecord[];
}

export interface DnsOperationResult {
  success: boolean;
  message: string;
}
