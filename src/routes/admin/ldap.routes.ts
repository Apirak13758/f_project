import { Elysia, t } from 'elysia';
import * as ldapService from '../../services/ldap.service';

export const ldapRoutes = new Elysia({ prefix: '/admin/ldap' })
  // ── Get list of configured LDAP servers ──
  .get('/servers', () => {
    return { success: true, servers: ldapService.getServers() };
  })

  // ── Get connection status + user count for a specific server ──
  .get('/server-status/:serverId', async ({ params }) => {
    try {
      const status = await ldapService.getServerStatus(params.serverId);
      return { success: true, status };
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  })

  // ── Get users from a specific server ──
  .get('/users/:serverId', async ({ params }) => {
    try {
      const users = await ldapService.getUsers(params.serverId);
      return { success: true, users };
    } catch (err: any) {
      return { success: false, message: err.message, users: [] };
    }
  })

  // ── Get single user by UID ──
  // For AD (internal): user object already contains flat computed fields (isDisabled, isLocked, …)
  // For OpenLDAP (external): accountStatus is returned as a separate nested object
  .get('/user/:serverId/:uid', async ({ params }) => {
    try {
      const [user, accountStatus] = await Promise.all([
        ldapService.getUserByUid(params.serverId, params.uid),
        ldapService.getAccountStatus(params.serverId, params.uid)
      ]);
      if (!user) {
        return { success: false, message: 'ไม่พบผู้ใช้งาน' };
      }
      return { success: true, user, accountStatus };
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  })

  // ── Get account status for a user ──
  .get('/account-status/:serverId/:uid', async ({ params }) => {
    try {
      const status = await ldapService.getAccountStatus(params.serverId, params.uid);
      if (!status) {
        return { success: false, message: 'ไม่พบผู้ใช้งาน' };
      }
      return { success: true, status };
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  })

  // ── Update account status (enable / disable / unlock) ──
  .post('/account-action', async ({ body }) => {
    try {
      const result = await ldapService.updateAccountStatus(
        body.serverId,
        body.uid,
        body.action as 'enable' | 'disable' | 'unlock'
      );
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      serverId: t.String(),
      uid: t.String(),
      action: t.Union([t.Literal('enable'), t.Literal('disable'), t.Literal('unlock')])
    })
  })

  // ── Create single user ──
  .post('/create/single', async ({ body }) => {
    try {
      const result = await ldapService.createSingleUser(body.serverId, {
        uid: body.uid,
        cn: body.cn,
        sn: body.sn,
        givenName: body.givenName,
        displayName: body.displayName,
        mail: body.mail,
        password: body.password,
        activityName: body.activityName,
        activityYearInstance: body.activityYearInstance,
        expireDate: body.expireDate
      });
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      serverId: t.String(),
      uid: t.String(),
      cn: t.String(),
      sn: t.Optional(t.String()),
      givenName: t.Optional(t.String()),
      displayName: t.Optional(t.String()),
      mail: t.String(),
      password: t.String(),
      activityName: t.String(),
      activityYearInstance: t.Optional(t.String()),
      expireDate: t.String()
    })
  })

  // ── Create multiple users ──
  .post('/create/multiple', async ({ body }) => {
    try {
      const result = await ldapService.createMultipleUsers(
        body.serverId,
        body.users,
        body.activityName,
        body.activityYearInstance || '',
        body.defaultExpireDate,
        body.generateMissingPasswords || false
      );
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      serverId: t.String(),
      activityName: t.String(),
      activityYearInstance: t.Optional(t.String()),
      defaultExpireDate: t.String(),
      generateMissingPasswords: t.Optional(t.Boolean()),
      users: t.Array(t.Object({
        uid: t.String(),
        cn: t.String(),
        sn: t.Optional(t.String()),
        givenName: t.Optional(t.String()),
        displayName: t.Optional(t.String()),
        mail: t.String(),
        password: t.String(),
        activityName: t.String(),
        activityYearInstance: t.Optional(t.String()),
        expireDate: t.String()
      }))
    })
  })

  // ── Update user ──
  .post('/update', async ({ body }) => {
    try {
      const result = await ldapService.updateUser(body.serverId, {
        uid: body.uid,
        cn: body.cn,
        sn: body.sn,
        displayName: body.displayName,
        mail: body.mail,
        expireDate: body.expireDate,
        passwordResetType: body.passwordResetType as any,
        newPassword: body.newPassword
      });
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      serverId: t.String(),
      uid: t.String(),
      cn: t.Optional(t.String()),
      sn: t.Optional(t.String()),
      displayName: t.Optional(t.String()),
      mail: t.Optional(t.String()),
      expireDate: t.Optional(t.String()),
      passwordResetType: t.Optional(t.String()),
      newPassword: t.Optional(t.String())
    })
  })

  // ── Change AD password ──
  .post('/change-password', async ({ body }) => {
    try {
      const result = await ldapService.changeAdPassword(body.serverId, body.uid, body.newPassword);
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      serverId: t.String(),
      uid: t.String(),
      newPassword: t.String()
    })
  })

  // ── Delete user ──
  .post('/delete', async ({ body }) => {
    try {
      if (body.uid !== body.confirmUid) {
        return { success: false, message: 'UID ที่กรอกไม่ตรงกัน' };
      }
      const result = await ldapService.deleteUser(body.serverId, body.uid);
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      serverId: t.String(),
      uid: t.String(),
      confirmUid: t.String()
    })
  })

  // ── Get events list ──
  .get('/events/:serverId', async ({ params }) => {
    try {
      const events = await ldapService.getEvents(params.serverId);
      return { success: true, events };
    } catch (err: any) {
      return { success: false, message: err.message, events: [] };
    }
  })

  // ── Create event (OU) + optional event number + group ──
  .post('/events/create', async ({ body }) => {
    try {
      const result = await ldapService.createEvent(body.serverId, body.eventName, body.eventNumber);
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      serverId: t.String(),
      eventName: t.String(),
      eventNumber: t.Optional(t.String())
    })
  })

  // ── Rename event OU ──
  .post('/events/rename', async ({ body }) => {
    try {
      const result = await ldapService.renameEvent(body.serverId, body.oldName, body.newName);
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      serverId: t.String(),
      oldName: t.String(),
      newName: t.String()
    })
  })

  // ── Rename event number sub-OU ──
  .post('/events/rename-number', async ({ body }) => {
    try {
      const result = await ldapService.renameEventNumber(body.serverId, body.eventName, body.oldNumber, body.newNumber);
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      serverId: t.String(),
      eventName: t.String(),
      oldNumber: t.String(),
      newNumber: t.String()
    })
  })

  // ── Delete entire event OU + all users + groups ──
  .post('/events/delete', async ({ body }) => {
    try {
      const result = await ldapService.deleteEvent(body.serverId, body.eventName);
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      serverId: t.String(),
      eventName: t.String()
    })
  })

  // ── Delete event number sub-OU + users + group ──
  .post('/events/delete-number', async ({ body }) => {
    try {
      const result = await ldapService.deleteEventNumber(body.serverId, body.eventName, body.eventNumber);
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      serverId: t.String(),
      eventName: t.String(),
      eventNumber: t.String()
    })
  })

  // ── Add event number to existing event + create group ──
  .post('/events/add-number', async ({ body }) => {
    try {
      const result = await ldapService.createEventNumber(body.serverId, body.eventName, body.eventNumber);
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      serverId: t.String(),
      eventName: t.String(),
      eventNumber: t.String()
    })
  })

  // ── Get groups list ──
  .get('/groups/:serverId', async ({ params }) => {
    try {
      const groups = await ldapService.getGroups(params.serverId);
      return { success: true, groups };
    } catch (err: any) {
      return { success: false, message: err.message, groups: [] };
    }
  })

  // ── Add members to group ──
  .post('/groups/add-members', async ({ body }) => {
    try {
      const result = await ldapService.addMembersToGroup(body.serverId, body.groupCn, body.memberDns);
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      serverId: t.String(),
      groupCn: t.String(),
      memberDns: t.Array(t.String())
    })
  })

  // ── Remove members from group ──
  .post('/groups/remove-members', async ({ body }) => {
    try {
      const result = await ldapService.removeMembersFromGroup(body.serverId, body.groupCn, body.memberDns);
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      serverId: t.String(),
      groupCn: t.String(),
      memberDns: t.Array(t.String())
    })
  })

  // ── Delete group ──
  .post('/groups/delete', async ({ body }) => {
    try {
      const result = await ldapService.deleteGroup(body.serverId, body.groupCn);
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      serverId: t.String(),
      groupCn: t.String()
    })
  });
