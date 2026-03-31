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
      return { success: false, message: err.message, data: [], pagination: { currentPage: 1, totalPages: 1, totalCount: 0, pageSize: 20 } };
    }
  })

  // ── Change user role ──
  .patch('/role', async ({ body }) => {
    try {
      const result = await userAdminService.changeRole(body.username, body.role as UserRole);
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      username: t.String(),
      role: t.String()
    })
  })

  // ── Change user status ──
  .patch('/status', async ({ body }) => {
    try {
      const result = await userAdminService.changeStatus(body.username, body.status as UserStatus);
      return result;
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }, {
    body: t.Object({
      username: t.String(),
      status: t.String()
    })
  });
