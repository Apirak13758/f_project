import { Elysia } from 'elysia';

type DbRole = 'USER' | 'STAFF' | 'ADMIN';

const ROLE_HIERARCHY: Record<DbRole, number> = {
  USER: 0,
  STAFF: 1,
  ADMIN: 2
};

/**
 * Creates a permission guard that requires minimum role level.
 * Must be used after authGuard.
 */
export const requireRole = (minimumRole: DbRole) => {
  return new Elysia({ name: `require-role-${minimumRole}` })
    .derive(({ authUser, set }: any) => {
      if (!authUser) {
        set.status = 401;
        throw new Error('Unauthorized: Not authenticated');
      }

      const userRoleLevel = ROLE_HIERARCHY[authUser.dbRole as DbRole] ?? 0;
      const requiredRoleLevel = ROLE_HIERARCHY[minimumRole];

      if (userRoleLevel < requiredRoleLevel) {
        set.status = 403;
        throw new Error('Forbidden: Insufficient permissions');
      }

      return {};
    });
};

/**
 * Shortcut: require ADMIN role
 */
export const requireAdmin = () => requireRole('ADMIN');

/**
 * Shortcut: require STAFF role (minimum)
 */
export const requireStaff = () => requireRole('STAFF');
