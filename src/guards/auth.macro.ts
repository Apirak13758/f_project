import { Elysia, status } from 'elysia';
import { bearer } from '@elysiajs/bearer';
import { eq } from 'drizzle-orm';
import { jwtPlugin, type JwtPayload } from '../plugins/jwt.plugin';
import { db } from '../db';
import { users } from '../db/schema';

export type DbRole = 'USER' | 'LECTURER' | 'DEVELOPER' | 'SECURITY' | 'STAFF' | 'ITSUPPORT' | 'ADMIN' | 'SUPER_ADMIN';
export type Feature = 'ldap' | 'email' | 'announcement' | 'logs' | 'policy';

const ROLE_HIERARCHY: Record<DbRole, number> = {
  USER:        0,
  STAFF:       0,
  LECTURER:    0,
  DEVELOPER:   1,
  SECURITY:    1,
  ITSUPPORT:   1,
  ADMIN:       2,
  SUPER_ADMIN: 3,
};

const FEATURE_PERMISSIONS: Record<Feature, Set<DbRole>> = {
  ldap:         new Set(['ITSUPPORT', 'ADMIN', 'SUPER_ADMIN']),
  email:        new Set(['ITSUPPORT', 'ADMIN', 'SUPER_ADMIN']),
  announcement: new Set(['DEVELOPER', 'ITSUPPORT', 'ADMIN', 'SUPER_ADMIN']),
  logs:         new Set(['ITSUPPORT', 'ADMIN', 'SUPER_ADMIN']),
  policy:       new Set(['ADMIN', 'SUPER_ADMIN']),
};

export const authMacro = new Elysia({ name: 'auth-macro' })
  .use(bearer())
  .use(jwtPlugin)
  .macro('isAuth', {
    resolve: async ({ jwt, bearer, cookie: { token: tokenCookie } }: any) => {
      const token = bearer || tokenCookie?.value;

      if (!token) {
        return status(401, 'Unauthorized: No token provided');
      }

      const payload = await jwt.verify(token);

      if (!payload) {
        return status(401, 'Unauthorized: Invalid or expired token');
      }

      const dbUser = await db.query.users.findFirst({
        where: eq(users.uid, payload.uid),
        columns: { role: true, status: true }
      });

      if (!dbUser) {
        return status(401, 'Unauthorized: User not found');
      }

      if (dbUser.status !== 'NORMAL') {
        return status(403, 'Forbidden: Account is not active');
      }

      return {
        authUser: {
          ...payload,
          dbRole: dbUser.role,
          isAllowed: true
        } as JwtPayload
      };
    }
  })
  .macro({
    requireRole: (minimumRole: DbRole) => ({
      beforeHandle({ authUser }: { authUser: JwtPayload }) {
        const userLevel = ROLE_HIERARCHY[authUser.dbRole] ?? 0;
        if (userLevel < ROLE_HIERARCHY[minimumRole])
          return status(403, 'Forbidden: Insufficient permissions');
      }
    })
  })
  .macro({
    requireFeature: (feature: Feature) => ({
      beforeHandle({ authUser }: { authUser: JwtPayload }) {
        if (!FEATURE_PERMISSIONS[feature]?.has(authUser.dbRole))
          return status(403, 'Forbidden: Insufficient permissions');
      }
    })
  });
