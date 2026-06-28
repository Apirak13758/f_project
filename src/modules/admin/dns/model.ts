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

// POST /da/domain/add
export const DaAddDomainBody = t.Object({ serverId: t.String(), domain: t.String() });
export type DaAddDomainBody = typeof DaAddDomainBody.static;

// POST /da/domain/delete
export const DaDeleteDomainBody = t.Object({ serverId: t.String(), domain: t.String() });
export type DaDeleteDomainBody = typeof DaDeleteDomainBody.static;

// POST /da/zone/record/add
export const DaAddZoneRecordBody = t.Object({
  serverId: t.String(),
  domain: t.String(),
  type: t.String(),
  name: t.String(),
  value: t.String(),
  ttl: t.Number({ default: 14400 }),
  priority: t.Optional(t.Number()),
});
export type DaAddZoneRecordBody = typeof DaAddZoneRecordBody.static;

// POST /da/zone/record/delete
export const DaDeleteZoneRecordBody = t.Object({
  serverId: t.String(),
  domain: t.String(),
  type: t.String(),
  name: t.String(),
  value: t.String(),
  priority: t.Optional(t.Number()),
});
export type DaDeleteZoneRecordBody = typeof DaDeleteZoneRecordBody.static;

// POST /da/zone/record/edit (delete old + add new)
export const DaEditZoneRecordBody = t.Object({
  serverId: t.String(),
  domain: t.String(),
  oldType: t.String(),
  oldName: t.String(),
  oldValue: t.String(),
  oldPriority: t.Optional(t.Number()),
  newType: t.String(),
  newName: t.String(),
  newValue: t.String(),
  newTtl: t.Number({ default: 14400 }),
  newPriority: t.Optional(t.Number()),
});
export type DaEditZoneRecordBody = typeof DaEditZoneRecordBody.static;

export const DnsAdminModel = new Elysia({ name: 'dns-admin-model' }).model({
  'dns.UpdateRecord': UpdateRecordBody,
  'dns.CreateRecord': CreateRecordBody,
  'dns.DeleteRecord': DeleteRecordBody,
  'dns.DaAddDomain': DaAddDomainBody,
  'dns.DaDeleteDomain': DaDeleteDomainBody,
  'dns.DaAddZoneRecord': DaAddZoneRecordBody,
  'dns.DaDeleteZoneRecord': DaDeleteZoneRecordBody,
  'dns.DaEditZoneRecord': DaEditZoneRecordBody,
});
