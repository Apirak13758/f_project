import { describe, expect, test } from 'bun:test';
import { decodeDnsRecord, encodeDnsRecord, buildUpdatedRecord } from './dns.codec';

// ── Ground-truth samples captured live (read-only) from the real
// it.kmitl.ac.th AD-integrated DNS zone. Field layout was verified by hand
// against these before writing the codec (see plan notes) — used here so
// the codec is tested against the actual MS-DNSP wire format, not just our
// own assumptions about it. ──

const REAL_A_HEX   = '0400010005f0000051000000000004b00000000018a63700a1f62695'; // dc=sulfur — A 161.246.38.149, ttl 1200
const REAL_SOA_HEX = '4a00060005f000000394000000000e1000000000000000000000940200000384000002580001518000000e1017050670726f746f6e026974056b6d69746c026163027468001b050a686f73746d6173746572026974056b6d69746c02616302746800';
const REAL_NS_HEX  = '1900020005f000000394000000000e10000000000000000017050672616469756d026974056b6d69746c02616302746800'; // dc=@ — NS radium.it.kmitl.ac.th

describe('decodeDnsRecord — real captured samples', () => {
  test('decodes a real A record', () => {
    const buf = Buffer.from(REAL_A_HEX, 'hex');
    const rec = decodeDnsRecord(buf);
    expect(rec.data).toEqual({ type: 'A', address: '161.246.38.149' });
    expect(rec.ttlSeconds).toBe(1200);
  });

  test('decodes a real SOA record matching known Windows defaults', () => {
    const buf = Buffer.from(REAL_SOA_HEX, 'hex');
    const rec = decodeDnsRecord(buf);
    expect(rec.data).toEqual({
      type: 'SOA',
      serial: 37890,
      refresh: 900,
      retry: 600,
      expire: 86400,
      minimumTtl: 3600,
      primaryServer: 'proton.it.kmitl.ac.th',
      zoneAdminEmail: 'hostmaster.it.kmitl.ac.th',
    });
    expect(rec.ttlSeconds).toBe(3600);
  });

  test('decodes a real NS record', () => {
    const buf = Buffer.from(REAL_NS_HEX, 'hex');
    const rec = decodeDnsRecord(buf);
    expect(rec.data).toEqual({ type: 'NS', target: 'radium.it.kmitl.ac.th' });
  });
});

describe('encodeDnsRecord — byte-identical round trip on real samples', () => {
  test('A record round-trips to the exact original bytes', () => {
    const buf = Buffer.from(REAL_A_HEX, 'hex');
    const decoded = decodeDnsRecord(buf);
    const reencoded = encodeDnsRecord(decoded);
    expect(reencoded.toString('hex')).toBe(REAL_A_HEX);
  });

  test('SOA record round-trips to the exact original bytes', () => {
    const buf = Buffer.from(REAL_SOA_HEX, 'hex');
    const decoded = decodeDnsRecord(buf);
    const reencoded = encodeDnsRecord(decoded);
    expect(reencoded.toString('hex')).toBe(REAL_SOA_HEX);
  });

  test('NS record round-trips to the exact original bytes', () => {
    const buf = Buffer.from(REAL_NS_HEX, 'hex');
    const decoded = decodeDnsRecord(buf);
    const reencoded = encodeDnsRecord(decoded);
    expect(reencoded.toString('hex')).toBe(REAL_NS_HEX);
  });
});

// ── Synthetic round-trips for types not observed live in this zone.
// These rely on the same DNS_COUNT_NAME / header building blocks already
// proven correct above — internal-consistency tests, not ground truth. ──

describe('encodeDnsRecord/decodeDnsRecord — synthetic round trips', () => {
  test('AAAA', () => {
    const input = { ttlSeconds: 300, data: { type: 'AAAA' as const, address: '2001:db8:0:0:0:0:0:1' } };
    const buf = encodeDnsRecord(input);
    expect(decodeDnsRecord(buf).data).toEqual(input.data);
  });

  test('AAAA accepts "::" compressed input and decodes to the expanded form', () => {
    const buf = encodeDnsRecord({ ttlSeconds: 300, data: { type: 'AAAA' as const, address: '2001:db8::1' } });
    expect(decodeDnsRecord(buf).data).toEqual({ type: 'AAAA', address: '2001:db8:0:0:0:0:0:1' });
  });

  test('CNAME', () => {
    const input = { ttlSeconds: 3600, data: { type: 'CNAME' as const, target: 'www.it.kmitl.ac.th' } };
    const buf = encodeDnsRecord(input);
    expect(decodeDnsRecord(buf).data).toEqual(input.data);
  });

  test('PTR', () => {
    const input = { ttlSeconds: 3600, data: { type: 'PTR' as const, target: 'host.it.kmitl.ac.th' } };
    const buf = encodeDnsRecord(input);
    expect(decodeDnsRecord(buf).data).toEqual(input.data);
  });

  test('MX', () => {
    const input = { ttlSeconds: 3600, data: { type: 'MX' as const, preference: 10, exchange: 'mail.it.kmitl.ac.th' } };
    const buf = encodeDnsRecord(input);
    expect(decodeDnsRecord(buf).data).toEqual(input.data);
  });

  test('SRV', () => {
    const input = {
      ttlSeconds: 600,
      data: { type: 'SRV' as const, priority: 0, weight: 100, port: 389, target: 'dc1.it.kmitl.ac.th' },
    };
    const buf = encodeDnsRecord(input);
    expect(decodeDnsRecord(buf).data).toEqual(input.data);
  });

  test('TXT with multiple strings', () => {
    const input = { ttlSeconds: 3600, data: { type: 'TXT' as const, strings: ['v=spf1 -all', 'second-string'] } };
    const buf = encodeDnsRecord(input);
    expect(decodeDnsRecord(buf).data).toEqual(input.data);
  });

  test('unknown type round-trips as raw hex', () => {
    // type 99 doesn't exist in our DNS_RECORD_TYPE map — exercise the fallback path
    const header = Buffer.alloc(24);
    header.writeUInt16LE(4, 0);   // dataLength
    header.writeUInt16LE(99, 2);  // type
    header.writeUInt8(5, 4);
    const payload = Buffer.from([1, 2, 3, 4]);
    const buf = Buffer.concat([header, payload]);

    const decoded = decodeDnsRecord(buf);
    expect(decoded.data).toEqual({ type: 'UNKNOWN', typeId: 99, raw: '01020304' });
  });
});

// ── Regression coverage for a bug caught in review: the write path only
// ever sends {ttlSeconds, data} (no header fields), so it's easy to silently
// zero out rank/version/serial/timeStamp on a real record. Every captured
// real record has rank=0xf0 — verify create defaults to that, and update
// preserves whatever the original record actually had. ──

describe('encodeDnsRecord — create defaults', () => {
  test('defaults rank to 0xf0 (RANK_ZONE) when not specified, matching real records', () => {
    const buf = encodeDnsRecord({ ttlSeconds: 3600, data: { type: 'A', address: '10.0.0.1' } });
    expect(decodeDnsRecord(buf).rank).toBe(0xf0);
  });
});

describe('buildUpdatedRecord — preserves header fields from the original record', () => {
  test('keeps rank/version/serial/timeStamp from the old record, only changes ttl + data', () => {
    const oldBuf = Buffer.from(REAL_A_HEX, 'hex');
    const old = decodeDnsRecord(oldBuf);

    const updatedBuf = buildUpdatedRecord(oldBuf, {
      ttlSeconds: 999,
      data: { type: 'A', address: '10.0.0.99' },
    });
    const updated = decodeDnsRecord(updatedBuf);

    expect(updated.rank).toBe(old.rank);
    expect(updated.version).toBe(old.version);
    expect(updated.serial).toBe(old.serial);
    expect(updated.timeStamp).toBe(old.timeStamp);
    expect(updated.ttlSeconds).toBe(999);
    expect(updated.data).toEqual({ type: 'A', address: '10.0.0.99' });
  });

  test('on the real SOA sample, preserves rank=0xf0 while changing serial/refresh', () => {
    const oldBuf = Buffer.from(REAL_SOA_HEX, 'hex');
    const old = decodeDnsRecord(oldBuf);

    const updatedBuf = buildUpdatedRecord(oldBuf, {
      ttlSeconds: old.ttlSeconds,
      data: { ...(old.data as any), refresh: 1800 },
    });
    const updated = decodeDnsRecord(updatedBuf);

    expect(updated.rank).toBe(0xf0);
    expect(updated.rank).toBe(old.rank);
    expect((updated.data as any).refresh).toBe(1800);
    expect((updated.data as any).serial).toBe((old.data as any).serial);
  });
});
