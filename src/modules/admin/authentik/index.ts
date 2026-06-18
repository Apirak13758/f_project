import { Elysia, status } from 'elysia';
import { authMacro } from '../../../guards/auth.macro';
import { AuthentikAdminModel } from './model';
import { AuthentikAdminService } from './service';
import { insertLog } from '../../../services/log.service';

export const authentikAdminModule = new Elysia({ prefix: '/admin/authentik' })
  .use(authMacro)
  .use(AuthentikAdminModel)
  .guard({ isAuth: true, requireFeature: 'ldap' }, (app) => app

    .get('/user-events/:username', async ({ params, query }) => {
      try {
        const events = await AuthentikAdminService.getUserEvents(
          params.username,
          query.page ?? 1,
          query.pageSize ?? 20,
          query.action
        );
        return { success: true, ...events };
      } catch (err: unknown) {
        return status(500, { success: false, message: (err as Error).message });
      }
    }, { query: 'authentik.UserEventsQuery' })

    .get('/user-sessions/:username', async ({ params }) => {
      try {
        const sessions = await AuthentikAdminService.getUserSessions(params.username);
        return { success: true, ...sessions };
      } catch (err: unknown) {
        return status(500, { success: false, message: (err as Error).message });
      }
    })

    .get('/user-mfa/:username', async ({ params }) => {
      try {
        const mfa = await AuthentikAdminService.getUserMfa(params.username);
        return { success: true, ...mfa };
      } catch (err: unknown) {
        return status(500, { success: false, message: (err as Error).message });
      }
    })

    .delete('/user-mfa/:deviceType/:deviceId', async ({ params, authUser }) => {
      try {
        await AuthentikAdminService.deleteMfaDevice(params.deviceType, params.deviceId);
        await insertLog(authUser.uid, 'delete_authentik_mfa', { deviceType: params.deviceType, deviceId: params.deviceId });
        return { success: true };
      } catch (err: unknown) {
        return status(500, { success: false, message: (err as Error).message });
      }
    }, { params: 'authentik.DeleteMfaParams' })
  );
