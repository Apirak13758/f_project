import { Elysia, t } from 'elysia';

// ── TypeBox schemas for AD DNS admin endpoints ──

const ServerIdBody = { serverId: t.String() };

const DnsRecordDataBody = t.Union([
  t.Object({ type: t.Literal('A'), address: t.String() }),
  t.Object({ type: t.Literal('AAAA'), address: t.String() }),
  t.Object({ type: t.Literal('CNAME'), target: t.String() }),
  t.Object({ type: t.Literal('NS'), target: t.String() }),
  t.Object({ type: t.Literal('PTR'), target: t.String() }),
  t.Object({ type: t.Literal('MX'), preference: t.Number(), exchange: t.String() }),
  t.Object({ type: t.Literal('SRV'), priority: t.Number(), weight: t.Number(), port: t.Number(), target: t.String() }),
  t.Object({ type: t.Literal('TXT'), strings: t.Array(t.String()) }),
  t.Object({
    type: t.Literal('SOA'),
    serial: t.Number(),
    refresh: t.Number(),
    retry: t.Number(),
    expire: t.Number(),
    minimumTtl: t.Number(),
    primaryServer: t.String(),
    zoneAdminEmail: t.String(),
  }),
]);

const RecordInputBody = t.Object({
  ttlSeconds: t.Number(),
  data: DnsRecordDataBody,
});

// POST /record/update
export const UpdateRecordBody = t.Object({
  ...ServerIdBody,
  nodeDn: t.String(),
  oldRecordHex: t.String(),
  newRecord: RecordInputBody,
});
export type UpdateRecordBody = typeof UpdateRecordBody.static;

// POST /record/create
export const CreateRecordBody = t.Object({
  ...ServerIdBody,
  zoneDn: t.String(),
  name: t.String(),
  record: RecordInputBody,
});
export type CreateRecordBody = typeof CreateRecordBody.static;

// POST /record/delete
export const DeleteRecordBody = t.Object({
  ...ServerIdBody,
  nodeDn: t.String(),
  recordHex: t.String(),
});
export type DeleteRecordBody = typeof DeleteRecordBody.static;

export const DnsAdminModel = new Elysia({ name: 'dns-admin-model' }).model({
  'dns.UpdateRecord': UpdateRecordBody,
  'dns.CreateRecord': CreateRecordBody,
  'dns.DeleteRecord': DeleteRecordBody,
});
