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

/**
 * Macro-based auth guard — replaces auth.guard.ts + permission.guard.ts.
 *
 * Usage on individual routes:
 *   .get('/path', handler, { isAuth: true })
 *   .get('/path', handler, { isAuth: true, requireRole: 'ADMIN' })
 *
 * Usage on an entire group via .guard():
 *   .guard({ isAuth: true, requireRole: 'ADMIN' }, (app) => app.get(...).post(...))
 *
 * isAuth:       Verifies the JWT from either the Bearer header (SSR) or the token cookie (browser AJAX),
 *               then checks the DB for live role/status.
 *               Resolves `authUser` into route context with fresh values from DB.
 * requireRole:  Checks authUser.dbRole meets the minimum required level (USER < STAFF < ADMIN).
 *
 * The DB check ensures banned/suspended users are locked out immediately rather
 * than waiting up to 8 hours for their JWT to expire.
 */
export const authMacro = new Elysia({ name: 'auth-macro' })
  .use(bearer())
  .use(jwtPlugin)
  .macro('isAuth', {
    resolve: async ({ jwt, bearer, cookie: { token: tokenCookie } }: any) => {
      // Hybrid auth: Header first (SvelteKit SSR), cookie fallback (browser AJAX)
      const token = bearer || tokenCookie?.value;

      if (!token)
        return status(401, 'Unauthorized: No token provided');

      const payload = await jwt.verify(token);   // returns JwtPayload | false (typed via schema)
      if (!payload)
        return status(401, 'Unauthorized: Invalid or expired token');

      // Live DB check — one query per authenticated request.
      // Fetches only role + status columns to minimise data transfer.
      const dbUser = await db.query.users.findFirst({
        where: eq(users.uid, payload.uid),
        columns: { role: true, status: true }
      });

      if (!dbUser)
        return status(401, 'Unauthorized: User not found');

      // Block any non-NORMAL account immediately — no waiting for JWT expiry.
      // SUSPENDED, BANNED, NOLOGIN are all treated as access-denied.
      if (dbUser.status !== 'NORMAL')
        return status(403, 'Forbidden: Account is not active');

      // Return live role from DB — overrides potentially stale JWT payload.
      return {
        authUser: {
          ...payload,
          dbRole: dbUser.role,   // live role — reflects admin changes without re-login
          isAllowed: true        // guaranteed by status check above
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
