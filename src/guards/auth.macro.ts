import { Elysia, status } from 'elysia';
import { bearer } from '@elysiajs/bearer';
import { eq } from 'drizzle-orm';
import { jwtPlugin, type JwtPayload } from '../plugins/jwt.plugin';
import { db } from '../db';
import { users } from '../db/schema';

type DbRole = 'USER' | 'STAFF' | 'ADMIN';

const ROLE_HIERARCHY: Record<DbRole, number> = {
  USER: 0,
  STAFF: 1,
  ADMIN: 2
};

export const authMacro = new Elysia({ name: 'auth-macro' })
  .use(bearer())
  .use(jwtPlugin)
  .macro('isAuth', {
    resolve: async ({ jwt, bearer, cookie: { token: tokenCookie } }: any) => {
      const token = bearer || tokenCookie?.value;

      console.log('[AUTH_MACRO] isAuth resolve called. hasBearer:', !!bearer, 'hasCookie:', !!tokenCookie?.value);

      if (!token) {
        console.warn('[AUTH_MACRO] No token provided');
        return status(401, 'Unauthorized: No token provided');
      }

      const payload = await jwt.verify(token);
      console.log('[AUTH_MACRO] jwt.verify result:', payload === false ? 'FALSE (invalid/expired)' : JSON.stringify(payload));

      if (!payload) {
        console.warn('[AUTH_MACRO] Token failed verification');
        return status(401, 'Unauthorized: Invalid or expired token');
      }

      const dbUser = await db.query.users.findFirst({
        where: eq(users.uid, payload.uid),
        columns: { role: true, status: true }
      });

      console.log('[AUTH_MACRO] DB user lookup for uid:', payload.uid, '→', dbUser);

      if (!dbUser) {
        console.warn('[AUTH_MACRO] User not found in DB for uid:', payload.uid);
        return status(401, 'Unauthorized: User not found');
      }

      if (dbUser.status !== 'NORMAL') {
        console.warn('[AUTH_MACRO] User status not NORMAL:', dbUser.status);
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
  });
