import { Elysia, status, t } from 'elysia';
import { authMacro } from '../../../guards/auth.macro';
import { DnsAdminModel } from './model';
import { DnsAdminService } from './service';
import { ldapErrorMessage } from '../../../services/ldap.service';
import { insertLog } from '../../../services/log.service';

export const dnsAdminModule = new Elysia({ prefix: '/admin/dns' })
  .use(authMacro)
  .use(DnsAdminModel)
  // Admin-only — DNS write access is far more dangerous than the ITSUPPORT-shared LDAP features.
  .guard({ isAuth: true, requireRole: 'ADMIN' }, (app) => app

    .get('/servers', () => ({
      success: true,
      servers: DnsAdminService.getServers()
    }))

    .get('/zones/:serverId', async ({ params }) => {
      try {
        const zones = await DnsAdminService.listZones(params.serverId);
        return { success: true, zones };
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err), zones: [] });
      }
    })

    .get('/zone/:serverId', async ({ params, query }) => {
      try {
        const nodes = await DnsAdminService.listZoneRecords(params.serverId, query.dn);
        return { success: true, nodes };
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err), nodes: [] });
      }
    }, { query: t.Object({ dn: t.String() }) })

    .get('/record/:serverId', async ({ params, query }) => {
      try {
        const node = await DnsAdminService.getNode(params.serverId, query.dn);
        if (!node) return status(404, { success: false, message: 'ไม่พบ DNS record' });
        return { success: true, node };
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { query: t.Object({ dn: t.String() }) })

    .post('/record/update', async ({ body, authUser }) => {
      try {
        const result = await DnsAdminService.updateRecord(body.serverId, body.nodeDn, body.oldRecordHex, body.newRecord);
        if (result.success) await insertLog(authUser.uid, 'update_dns_record', { serverId: body.serverId, nodeDn: body.nodeDn });
        return result;
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'dns.UpdateRecord' })

    .post('/record/create', async ({ body, authUser }) => {
      try {
        const result = await DnsAdminService.createRecord(body.serverId, body.zoneDn, body.name, body.record);
        if (result.success) await insertLog(authUser.uid, 'create_dns_record', { serverId: body.serverId, zoneDn: body.zoneDn, name: body.name });
        return result;
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'dns.CreateRecord' })

    .post('/record/delete', async ({ body, authUser }) => {
      try {
        const result = await DnsAdminService.deleteRecord(body.serverId, body.nodeDn, body.recordHex);
        if (result.success) await insertLog(authUser.uid, 'delete_dns_record', { serverId: body.serverId, nodeDn: body.nodeDn });
        return result;
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'dns.DeleteRecord' })
  );
