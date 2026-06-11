import { Elysia, status } from 'elysia';
import { authMacro } from '../../../guards/auth.macro';
import { AdminUsersModel } from './model';
import { AdminUserService } from './service';
import { ldapErrorMessage } from '../../../services/ldap.service';

export const adminUsersModule = new Elysia({ prefix: '/admin/users' })
  .use(authMacro)
  .use(AdminUsersModel)
  // All routes inside this guard require a valid JWT + ADMIN role
  .guard({ isAuth: true, requireRole: 'ADMIN' }, (app) => app

    .get('/', async ({ query }) => {
      try {
        const result = await AdminUserService.listUsers(query);
        return { success: true, ...result };
      } catch (err: unknown) {
        return status(500, {
          success: false,
          message: ldapErrorMessage(err),
          data: [],
          pagination: { currentPage: 1, totalPages: 1, totalCount: 0, pageSize: 20 }
        });
      }
    }, { query: 'admin.users.UserListQuery' })

    .patch('/role', async ({ body }) => {
      try {
        return await AdminUserService.changeRole(body.username, body.role);
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'admin.users.ChangeRoleBody' })

    .patch('/status', async ({ body }) => {
      try {
        return await AdminUserService.changeStatus(body.username, body.status);
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { body: 'admin.users.ChangeStatusBody' })
  );
