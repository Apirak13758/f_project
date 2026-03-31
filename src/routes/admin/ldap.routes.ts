import { Elysia, t } from 'elysia';
import * as ldapService from '../../services/ldap.service';

export const ldapRoutes = new Elysia({ prefix: '/admin/ldap' })
  // ── Get list of configured LDAP servers ──
  .get('/servers', () => {
    return { success: true, servers: ldapService.getServers() };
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
  .get('/user/:serverId/:uid', async ({ params }) => {
    try {
      const user = await ldapService.getUserByUid(params.serverId, params.uid);
      if (!user) {
        return { success: false, message: 'ไม่พบผู้ใช้งาน' };
      }
      return { success: true, user };
    } catch (err: any) {
      return { success: false, message: err.message };
    }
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
  });
