import { getUsers, changeRole, changeStatus } from '../../../services/user-admin.service';
import type { UserListQuery } from './model';

type DbRole   = 'USER' | 'LECTURER' | 'DEVELOPER' | 'SECURITY' | 'STAFF' | 'ITSUPPORT' | 'ADMIN' | 'SUPER_ADMIN';
type DbStatus = 'NORMAL' | 'SUSPENDED' | 'BANNED' | 'NOLOGIN';

/**
 * Admin user service — delegates to user-admin.service.ts.
 * Abstract class with static methods: no HTTP coupling, easy to test.
 */
export abstract class AdminUserService {
  static listUsers(filters: UserListQuery) {
    return getUsers({
      searchTerm:    filters.search        ?? '',
      role:          (filters.role         ?? '') as DbRole | '',
      status:        (filters.status       ?? '') as DbStatus | '',
      sortColumn:    (filters.sortColumn   ?? 'username') as any,
      sortDirection: (filters.sortDirection ?? 'asc') as 'asc' | 'desc',
      page:          filters.page     ?? 1,
      pageSize:      filters.pageSize ?? 20
    });
  }

  static changeRole(username: string, role: DbRole) {
    return changeRole(username, role);
  }

  static changeStatus(username: string, s: DbStatus) {
    return changeStatus(username, s);
  }
}
