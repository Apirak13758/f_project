// ── MS-DNSP DNS_RPC_RECORD codec ──
//
// Encodes/decodes the binary `dnsRecord` LDAP attribute value used by
// AD-integrated DNS zones. Header layout and the SOA/NS payload format were
// verified byte-for-byte against live records (see dns.codec.test.ts).
// CNAME/PTR/MX/SRV/TXT/AAAA share the same DNS_COUNT_NAME building block
// already proven correct by the SOA/NS verification.
import { DNS_RECORD_TYPE } from '../models/dns.model';
import type { DecodedDnsRecord, DnsRecordData } from '../models/dns.model';

const HEADER_LEN = 24;

const TYPE_NAME_BY_ID: Record<number, keyof typeof DNS_RECORD_TYPE> =
  Object.fromEntries(Object.entries(DNS_RECORD_TYPE).map(([name, id]) => [id, name])) as any;

// ── DNS_COUNT_NAME (domain name encoding used inside record payloads) ──
// Layout: Length(1) LabelCount(1) RawName(Length bytes) — RawName is a
// sequence of [labelLen(1) + labelBytes] per label, followed by a single
// 0x00 root terminator byte. Length counts all of RawName (labels + the
// terminator byte).

function readCountName(buf: Buffer, offset: number): { name: string; end: number } {
  const length = buf.readUInt8(offset);
  const labelCount = buf.readUInt8(offset + 1);
  let p = offset + 2;
  const labels: string[] = [];
  for (let i = 0; i < labelCount; i++) {
    const labelLen = buf.readUInt8(p);
    p += 1;
    labels.push(buf.slice(p, p + labelLen).toString('ascii'));
    p += labelLen;
  }
  return { name: labels.join('.'), end: offset + 2 + length };
}

function writeCountName(name: string): Buffer {
  const labels = name.length > 0 ? name.split('.') : [];
  const parts: Buffer[] = [];
  for (const label of labels) {
    parts.push(Buffer.from([label.length]));
    parts.push(Buffer.from(label, 'ascii'));
  }
  parts.push(Buffer.from([0])); // root terminator
  const rawName = Buffer.concat(parts);
  const head = Buffer.from([rawName.length, labels.length]);
  return Buffer.concat([head, rawName]);
}

/** Expand a possibly-compressed ("::") IPv6 address string into 8 16-bit groups. */
function expandIpv6Groups(address: string): number[] {
  const [head, tail] = address.split('::');
  const headParts = head ? head.split(':').filter(Boolean) : [];
  const tailParts = tail ? tail.split(':').filter(Boolean) : [];
  const missing = 8 - headParts.length - tailParts.length;
  const allParts = address.includes('::')
    ? [...headParts, ...Array(Math.max(missing, 0)).fill('0'), ...tailParts]
    : address.split(':');
  return Array.from({ length: 8 }, (_, i) => parseInt(allParts[i] || '0', 16));
}

// ── Per-type payload decode/encode ──

function decodePayload(typeId: number, payload: Buffer): DnsRecordData {
  const typeName = TYPE_NAME_BY_ID[typeId];
  switch (typeName) {
    case 'A':
      return { type: 'A', address: `${payload[0]}.${payload[1]}.${payload[2]}.${payload[3]}` };

    case 'AAAA': {
      const parts: string[] = [];
      for (let i = 0; i < 16; i += 2) parts.push(payload.readUInt16BE(i).toString(16));
      return { type: 'AAAA', address: parts.join(':') };
    }

    case 'CNAME': {
      const { name } = readCountName(payload, 0);
      return { type: 'CNAME', target: name };
    }

    case 'NS': {
      const { name } = readCountName(payload, 0);
      return { type: 'NS', target: name };
    }

    case 'PTR': {
      const { name } = readCountName(payload, 0);
      return { type: 'PTR', target: name };
    }

    case 'MX': {
      const preference = payload.readUInt16BE(0);
      const { name } = readCountName(payload, 2);
      return { type: 'MX', preference, exchange: name };
    }

    case 'SRV': {
      const priority = payload.readUInt16BE(0);
      const weight = payload.readUInt16BE(2);
      const port = payload.readUInt16BE(4);
      const { name } = readCountName(payload, 6);
      return { type: 'SRV', priority, weight, port, target: name };
    }

    case 'TXT': {
      const strings: string[] = [];
      let p = 0;
      while (p < payload.length) {
        const len = payload.readUInt8(p);
        p += 1;
        strings.push(payload.slice(p, p + len).toString('utf8'));
        p += len;
      }
      return { type: 'TXT', strings };
    }

    case 'SOA': {
      const serial = payload.readUInt32BE(0);
      const refresh = payload.readUInt32BE(4);
      const retry = payload.readUInt32BE(8);
      const expire = payload.readUInt32BE(12);
      const minimumTtl = payload.readUInt32BE(16);
      const primary = readCountName(payload, 20);
      const admin = readCountName(payload, primary.end);
      return {
        type: 'SOA',
        serial,
        refresh,
        retry,
        expire,
        minimumTtl,
        primaryServer: primary.name,
        zoneAdminEmail: admin.name,
      };
    }

    default:
      return { type: 'UNKNOWN', typeId, raw: payload.toString('hex') };
  }
}

function encodePayload(data: DnsRecordData): { typeId: number; payload: Buffer } {
  switch (data.type) {
    case 'A': {
      const octets = data.address.split('.').map(Number);
      return { typeId: DNS_RECORD_TYPE.A, payload: Buffer.from(octets) };
    }

    case 'AAAA': {
      const groups = expandIpv6Groups(data.address);
      const payload = Buffer.alloc(16);
      for (let i = 0; i < 8; i++) payload.writeUInt16BE(groups[i], i * 2);
      return { typeId: DNS_RECORD_TYPE.AAAA, payload };
    }

    case 'CNAME':
      return { typeId: DNS_RECORD_TYPE.CNAME, payload: writeCountName(data.target) };

    case 'NS':
      return { typeId: DNS_RECORD_TYPE.NS, payload: writeCountName(data.target) };

    case 'PTR':
      return { typeId: DNS_RECORD_TYPE.PTR, payload: writeCountName(data.target) };

    case 'MX': {
      const pref = Buffer.alloc(2);
      pref.writeUInt16BE(data.preference, 0);
      return { typeId: DNS_RECORD_TYPE.MX, payload: Buffer.concat([pref, writeCountName(data.exchange)]) };
    }

    case 'SRV': {
      const head = Buffer.alloc(6);
      head.writeUInt16BE(data.priority, 0);
      head.writeUInt16BE(data.weight, 2);
      head.writeUInt16BE(data.port, 4);
      return { typeId: DNS_RECORD_TYPE.SRV, payload: Buffer.concat([head, writeCountName(data.target)]) };
    }

    case 'TXT': {
      const parts = data.strings.map(s => {
        const strBuf = Buffer.from(s, 'utf8');
        return Buffer.concat([Buffer.from([strBuf.length]), strBuf]);
      });
      return { typeId: DNS_RECORD_TYPE.TXT, payload: Buffer.concat(parts) };
    }

    case 'SOA': {
      const nums = Buffer.alloc(20);
      nums.writeUInt32BE(data.serial, 0);
      nums.writeUInt32BE(data.refresh, 4);
      nums.writeUInt32BE(data.retry, 8);
      nums.writeUInt32BE(data.expire, 12);
      nums.writeUInt32BE(data.minimumTtl, 16);
      return {
        typeId: DNS_RECORD_TYPE.SOA,
        payload: Buffer.concat([nums, writeCountName(data.primaryServer), writeCountName(data.zoneAdminEmail)]),
      };
    }

    case 'UNKNOWN':
      return { typeId: data.typeId, payload: Buffer.from(data.raw, 'hex') };
  }
}

// ── Public codec API ──

export function decodeDnsRecord(buf: Buffer): DecodedDnsRecord {
  const dataLength = buf.readUInt16LE(0);
  const typeId = buf.readUInt16LE(2);
  const version = buf.readUInt8(4);
  const rank = buf.readUInt8(5);
  const flags = buf.readUInt16LE(6);
  const serial = buf.readUInt32LE(8);
  const ttlSeconds = buf.readUInt32BE(12);
  const timeStamp = buf.readUInt32LE(20);
  const payload = buf.slice(HEADER_LEN, HEADER_LEN + dataLength);

  return {
    raw: Buffer.from(buf),
    rawHex: buf.toString('hex'),
    version,
    rank,
    flags,
    serial,
    ttlSeconds,
    timeStamp,
    data: decodePayload(typeId, payload),
  };
}

export interface EncodeDnsRecordInput {
  version?: number;
  rank?: number;
  flags?: number;
  serial?: number;
  timeStamp?: number;
  ttlSeconds: number;
  data: DnsRecordData;
}

export function encodeDnsRecord(input: EncodeDnsRecordInput): Buffer {
  const { typeId, payload } = encodePayload(input.data);
  const header = Buffer.alloc(HEADER_LEN);
  header.writeUInt16LE(payload.length, 0);
  header.writeUInt16LE(typeId, 2);
  header.writeUInt8(input.version ?? 5, 4);
  // 0xf0 (RANK_ZONE) is what every authoritative zone-root record we captured
  // uses (A/SOA/NS samples all have rank=f0) — default to that rather than 0
  // so a freshly created record looks like a normal AD DNS record.
  header.writeUInt8(input.rank ?? 0xf0, 5);
  header.writeUInt16LE(input.flags ?? 0, 6);
  header.writeUInt32LE(input.serial ?? 0, 8);
  header.writeUInt32BE(input.ttlSeconds, 12);
  header.writeUInt32LE(0, 16); // reserved
  header.writeUInt32LE(input.timeStamp ?? 0, 20);
  return Buffer.concat([header, payload]);
}

/**
 * Re-encode a record for an update, preserving the *original* record's
 * header fields (version/rank/flags/serial/timeStamp) — AD assigns these
 * based on how the record was created (e.g. rank=0xf0 for authoritative
 * zone-root records), and the UI only ever sends back {ttlSeconds, data}.
 * Defaulting those fields to 0 instead of carrying them over would silently
 * downgrade the record's rank on every edit.
 */
export function buildUpdatedRecord(oldBuf: Buffer, update: { ttlSeconds: number; data: DnsRecordData }): Buffer {
  const old = decodeDnsRecord(oldBuf);
  return encodeDnsRecord({
    version: old.version,
    rank: old.rank,
    flags: old.flags,
    serial: old.serial,
    timeStamp: old.timeStamp,
    ttlSeconds: update.ttlSeconds,
    data: update.data,
  });
}
