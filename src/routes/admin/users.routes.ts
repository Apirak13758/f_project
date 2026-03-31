import { Elysia, t } from 'elysia';
import * as userAdminService from '../../services/user-admin.service';
import type { UserRole, UserStatus } from '../../models/user.model';

export const usersRoutes = new Elysia({ prefix: '/admin/users' })
  // ── Get paginated users list ──
  .get('/', async ({ query }) => {
    try {
      const result = await userAdminService.getUsers({
        searchTerm: query.search || '',
        role: (query.role as UserRole) || '',
        status: (query.status as UserStatus) || '',
        sortColumn: (query.sortColumn as any) || 'username',
        sortDirection: (query.sortDirection as any) || 'asc',
        page: Number(query.page) || 1,
        pageSize: Number(query.pageSize) || 20
      });
      return { success: true, ...result };
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  })

  // ── Change user role ──
  .patch('/role', async ({ body }) => {
    try {
      const result = await userAdminService.changeRole(body.uid, body.role as UserRole);
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      uid: t.String(),
      role: t.String()
    })
  })

  // ── Change user status ──
  .patch('/status', async ({ body }) => {
    try {
      const result = await userAdminService.changeStatus(body.uid, body.status as UserStatus);
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      uid: t.String(),
      status: t.String()
    })
  });
