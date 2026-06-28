import { Elysia, status, t } from 'elysia';
import { authMacro } from '../../../guards/auth.macro';
import { LdapAdminModel } from './model';
import { LdapAdminService } from './service';
import { ldapErrorMessage } from '../../../services/ldap.service';
import { insertLog } from '../../../services/log.service';

export const ldapAdminModule = new Elysia({ prefix: '/admin/ldap' })
  .use(authMacro)
  .use(LdapAdminModel)
  // All routes inside this guard require a valid JWT + ldap feature access (ITSUPPORT or ADMIN)
  .guard({ isAuth: true, requireFeature: 'ldap' }, (app) => app

    // ── Server management ──

    .get('/servers', () => ({
      success: true,
      servers: LdapAdminService.getServers()
    }))

    .get('/server-status/:serverId', async ({ params }) => {
      try {
        const s = await LdapAdminService.getServerStatus(params.serverId);
        return { success: true, status: s };
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    })

    // ── User read operations ──

    .get('/users/:serverId', async ({ params }) => {
      try {
        const users = await LdapAdminService.getUsers(params.serverId);
        return { success: true, users };
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err), users: [] });
      }
    })

    .get('/user/:serverId/:uid', async ({ params }) => {
      try {
        const [user, accountStatus] = await Promise.all([
          LdapAdminService.getUserByUid(params.serverId, params.uid),
          LdapAdminService.getAccountStatus(params.serverId, params.uid)
        ]);
        if (!user) return status(404, { success: false, message: 'ไม่พบผู้ใช้งาน' });
        return { success: true, user, accountStatus };
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    })

    .get('/account-status/:serverId/:uid', async ({ params }) => {
      try {
        const s = await LdapAdminService.getAccountStatus(params.serverId, params.uid);
        if (!s) return status(404, { success: false, message: 'ไม่พบผู้ใช้งาน' });
        return { success: true, status: s };
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    })

    // ── Account actions ──

    .post('/account-action', async ({ body, authUser }) => {
      try {
        const result = await LdapAdminService.updateAccountStatus(body.serverId, body.uid, body.action);
        if (result.success) await insertLog(authUser.uid, 'account_action', { serverId: body.serverId, uid: body.uid, action: body.action });
        return result;
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.AccountAction' })

    // ── User write operations ──

    .post('/create/single', async ({ body, authUser }) => {
      try {
        const result = await LdapAdminService.createSingleUser(body.serverId, {
          uid:                  body.uid,
          cn:                   body.cn,
          sn:                   body.sn,
          givenName:            body.givenName,
          displayName:          body.displayName,
          mail:                 body.mail,
          password:             body.password,
          activityName:         body.activityName,
          activityYearInstance: body.activityYearInstance,
          expireDate:           body.expireDate,
          targetOuDn:           body.targetOuDn
        });
        if (result.success) await insertLog(authUser.uid, 'create_ldap_user', { serverId: body.serverId, uid: body.uid, cn: body.cn, mail: body.mail });
        return result;
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.CreateSingleUser' })

    .post('/create/multiple', async ({ body, authUser }) => {
      try {
        const result = await LdapAdminService.createMultipleUsers(
          body.serverId,
          body.users,
          body.activityName,
          body.activityYearInstance ?? '',
          body.defaultExpireDate,
          body.generateMissingPasswords ?? false
        );
        if (result.success) await insertLog(authUser.uid, 'create_ldap_users_bulk', { serverId: body.serverId, count: body.users.length });
        return result;
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.CreateMultipleUsers' })

    .post('/update', async ({ body, authUser }) => {
      try {
        const result = await LdapAdminService.updateUser(body.serverId, {
          uid:               body.uid,
          cn:                body.cn,
          sn:                body.sn,
          displayName:       body.displayName,
          mail:              body.mail,
          expireDate:        body.expireDate,
          passwordResetType: body.passwordResetType,
          newPassword:       body.newPassword
        });
        if (result.success) await insertLog(authUser.uid, 'update_ldap_user', { serverId: body.serverId, uid: body.uid });
        return result;
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.UpdateUser' })

    .post('/change-password', async ({ body, authUser }) => {
      try {
        const result = await LdapAdminService.changeAdPassword(body.serverId, body.uid, body.newPassword);
        if (result.success) await insertLog(authUser.uid, 'change_password', { serverId: body.serverId, uid: body.uid });
        return result;
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.ChangePassword' })

    .post('/delete', async ({ body, authUser }) => {
      try {
        if (authUser.dbRole !== 'ADMIN')
          return status(403, { success: false, message: 'Forbidden: Admin only' });
        if (body.uid !== body.confirmUid)
          return status(400, { success: false, message: 'UID ที่กรอกไม่ตรงกัน' });
        const result = await LdapAdminService.deleteUser(body.serverId, body.uid);
        if (result.success) await insertLog(authUser.uid, 'delete_ldap_user', { serverId: body.serverId, uid: body.uid });
        return result;
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.DeleteUser' })

    // ── Event management ──

    .get('/events/:serverId', async ({ params }) => {
      try {
        const events = await LdapAdminService.getEvents(params.serverId);
        return { success: true, events };
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err), events: [] });
      }
    })

    .post('/events/create', async ({ body }) => {
      try {
        return await LdapAdminService.createEvent(body.serverId, body.eventName, body.eventNumber);
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.CreateEvent' })

    .post('/events/rename', async ({ body }) => {
      try {
        return await LdapAdminService.renameEvent(body.serverId, body.oldName, body.newName);
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.RenameEvent' })

    .post('/events/rename-number', async ({ body }) => {
      try {
        return await LdapAdminService.renameEventNumber(
          body.serverId, body.eventName, body.oldNumber, body.newNumber
        );
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.RenameEventNumber' })

    .post('/events/delete', async ({ body }) => {
      try {
        return await LdapAdminService.deleteEvent(body.serverId, body.eventName);
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.DeleteEvent' })

    .post('/events/delete-number', async ({ body }) => {
      try {
        return await LdapAdminService.deleteEventNumber(
          body.serverId, body.eventName, body.eventNumber
        );
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.EventNumber' })

    .post('/events/add-number', async ({ body }) => {
      try {
        return await LdapAdminService.createEventNumber(
          body.serverId, body.eventName, body.eventNumber
        );
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.EventNumber' })

    // ── Group management ──

    .get('/groups/user/:serverId/:uid', async ({ params }) => {
      try {
        const groups = await LdapAdminService.getUserGroups(params.serverId, params.uid);
        return { success: true, groups };
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err), groups: [] });
      }
    })

    .get('/groups/:serverId', async ({ params }) => {
      try {
        const groups = await LdapAdminService.getGroups(params.serverId);
        return { success: true, groups };
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err), groups: [] });
      }
    })

    .get('/groups-names/:serverId', async ({ params }) => {
      try {
        const groups = await LdapAdminService.getGroupNames(params.serverId);
        return { success: true, groups };
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err), groups: [] });
      }
    })

    .post('/groups/add-members', async ({ body, authUser }) => {
      try {
        const result = await LdapAdminService.addMembersToGroup(body.serverId, body.groupCn, body.memberDns, body.groupDn);
        if (result.success) await insertLog(authUser.uid, 'add_group_members', { serverId: body.serverId, groupCn: body.groupCn, count: body.memberDns.length });
        return result;
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.GroupMembers' })

    .post('/groups/remove-members', async ({ body, authUser }) => {
      try {
        const result = await LdapAdminService.removeMembersFromGroup(body.serverId, body.groupCn, body.memberDns, body.groupDn);
        if (result.success) await insertLog(authUser.uid, 'remove_group_members', { serverId: body.serverId, groupCn: body.groupCn, count: body.memberDns.length });
        return result;
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.GroupMembers' })

    .post('/groups/delete', async ({ body, authUser }) => {
      try {
        const result = await LdapAdminService.deleteGroup(body.serverId, body.groupCn, body.groupDn);
        if (result.success) await insertLog(authUser.uid, 'delete_group', { serverId: body.serverId, groupCn: body.groupCn });
        return result;
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.DeleteGroup' })

    .post('/groups/create', async ({ body, authUser }) => {
      try {
        const result = await LdapAdminService.createGroup(body.serverId, body.groupCn);
        if (result.success) await insertLog(authUser.uid, 'create_group', { serverId: body.serverId, groupCn: body.groupCn });
        return result;
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.CreateGroup' })

    .post('/lock-account', async ({ body, authUser }) => {
      try {
        const result = await LdapAdminService.lockAccountTimed(body.serverId, body.uid, body.durationMinutes);
        if (result.success) await insertLog(authUser.uid, 'lock_account', { serverId: body.serverId, uid: body.uid, durationMinutes: body.durationMinutes });
        return result;
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.LockAccount' })

    .post('/test-login', async ({ body }) => {
      try {
        return await LdapAdminService.testLogin(body.serverId, body.username, body.password);
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.TestLogin' })

    // ── Explorer: OU tree ──

    .get('/tree/:serverId', async ({ params }) => {
      try {
        const tree = await LdapAdminService.browseTree(params.serverId);
        return { success: true, tree };
      } catch (err: any) {
        return status(500, { success: false, message: ldapErrorMessage(err), tree: [] });
      }
    })

    // ── Explorer: single entry attributes ──

    .get('/entry/:serverId', async ({ params, query }) => {
      try {
        const attributes = await LdapAdminService.getEntryAttributes(params.serverId, query.dn);
        return { success: true, attributes };
      } catch (err: any) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { query: t.Object({ dn: t.String() }) })

    // ── Explorer: bulk update multiple users ──

    .post('/bulk-update', async ({ body }) => {
      try {
        return await LdapAdminService.bulkUpdateUsers(body.serverId, body.uids, body.changes);
      } catch (err: any) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.BulkUpdate' })

    // ── OU management ──

    .get('/ou-children/:serverId', async ({ params, query }) => {
      try {
        const parentDn = query.parentDn;
        const nodes = await LdapAdminService.listOuChildren(params.serverId, parentDn);
        return { success: true, nodes };
      } catch (err: any) {
        return status(500, { success: false, message: ldapErrorMessage(err), nodes: [] });
      }
    }, { query: t.Object({ parentDn: t.String() }) })

    .post('/create-ou', async ({ body }) => {
      try {
        return await LdapAdminService.createOu(body.serverId, body.parentDn, body.ouName);
      } catch (err: any) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.CreateOu' })

    // ── Service Accounts ──

    .get('/service-accounts/:serverId', async ({ params }) => {
      try {
        const accounts = await LdapAdminService.getServiceAccounts(params.serverId);
        return { success: true, accounts };
      } catch (err: any) {
        return status(500, { success: false, message: ldapErrorMessage(err), accounts: [] });
      }
    })

    .post('/create/service-account', async ({ body, authUser }) => {
      try {
        const result = await LdapAdminService.createServiceAccount(body.serverId, body.name, body.description ?? '');
        if (result.success) await insertLog(authUser.uid, 'create_service_account', { serverId: body.serverId, sam: body.name });
        return result;
      } catch (err: any) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.CreateServiceAccount' })

    .post('/delete/service-account', async ({ body, authUser }) => {
      try {
        if (body.sam !== body.confirmSam)
          return status(400, { success: false, message: 'sAMAccountName ที่กรอกไม่ตรงกัน' });
        const result = await LdapAdminService.deleteServiceAccount(body.serverId, body.sam);
        if (result.success) await insertLog(authUser.uid, 'delete_service_account', { serverId: body.serverId, sam: body.sam });
        return result;
      } catch (err: any) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'ldap.DeleteServiceAccount' })
  );
