import { Elysia, status } from 'elysia';
import { AuthentikAuth, type AuthentikUser } from '../../../lib/authentik';
import { jwtPlugin } from '../../../plugins/jwt.plugin';
import { db } from '../../../db';
import { users } from '../../../db/schema';

// ─── Role Mapping ─────────────────────────────────────────────────────────────

function mapRole(groups: string[]): 'ADMIN' | 'STAFF' | 'USER' {
  const g = groups.map(s => s.toLowerCase());
  if (g.some(s => /admin/i.test(s)))              return 'ADMIN';
  if (g.some(s => /staff|tech|support/i.test(s))) return 'STAFF';
  return 'USER';
}

// ─── Authentik OIDC Plugin ────────────────────────────────────────────────────
// Routes registered by the plugin (relative, prefix /auth applied by parent):
//   GET /sso/login    → /auth/sso/login
//   GET /sso/callback → /auth/sso/callback
//   GET /sso/logout   → /auth/sso/logout

const authentik = new AuthentikAuth({
  issuer:             process.env.AUTHENTIK_ISSUER!,
  clientId:           process.env.OIDC_CLIENT_ID!,
  clientSecret:       process.env.OIDC_CLIENT_SECRET!,
  redirectUri:        process.env.OIDC_REDIRECT_URI!,
  sessionSecret:      process.env.SESSION_SECRET!,
  basePath:           process.env.BASE_PATH + '/sso',
  postLoginRedirect:  process.env.BASE_PATH + '/auth/sso/complete',
  postLogoutRedirect: (process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173') + '/auth/logout-complete',
  allowHttp:          true,
  prompt:             'consent',
});

// ─── SSO Module ───────────────────────────────────────────────────────────────

export const ssoModule = new Elysia()
  .use(authentik.plugin())
  .use(jwtPlugin)

  .get('/sso/complete', async ({ user, jwt, redirect, set }) => {
    const ssoUser = user as AuthentikUser | null;

    if (!ssoUser) {
      set.status = 401;
      return { success: false, message: 'SSO authentication failed — no user session.' };
    }

    const username = ssoUser.preferred_username || ssoUser.sub;
    const nameParts = ssoUser.name.trim().split(/\s+/);
    const firstname = nameParts[0] ?? username;
    const lastname  = nameParts.slice(1).join(' ') || '-';
    const dbRole    = mapRole(ssoUser.groups);

    // Upsert: create user on first SSO login, update name/lastSeen on subsequent logins.
    // password/hash are set to placeholder — SSO users never use local auth.
    // Role is only written on insert (onConflict doesn't overwrite manual role edits).
    const [dbUser] = await db
      .insert(users)
      .values({
        username,
        password:  'SSO_MANAGED',
        hash:      'SSO_MANAGED',
        firstname,
        lastname,
        role:      dbRole,
        status:    'NORMAL',
        lastSeen:  new Date(),
      })
      .onConflictDoUpdate({
        target: users.username,
        set: {
          firstname,
          lastname,
          lastSeen:  new Date(),
          updatedAt: new Date(),
        },
      })
      .returning({
        uid:    users.uid,
        role:   users.role,
        status: users.status,
      });

    if (!dbUser) {
      console.error('[SSO/COMPLETE] DB upsert returned no row for:', username);
      set.status = 500;
      return { success: false, message: 'Failed to provision user account.' };
    }

    if (dbUser.status !== 'NORMAL') {
      console.warn('[SSO/COMPLETE] Account suspended for:', username);
      set.status = 403;
      return { success: false, message: 'Account is suspended. Contact administrator.' };
    }

    const payload = {
      id:        username,
      name:      ssoUser.name,
      uid:       dbUser.uid,          // actual UUID from DB — required by auth macro
      role:      dbUser.role.toLowerCase(),
      dbRole:    dbUser.role,
      isAllowed: true,
      exp:       Math.floor(Date.now() / 1000) + 8 * 3600,
    };

    const token = await jwt.sign(payload);
    const frontendOrigin = process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173';

    console.log('[SSO/COMPLETE] Session token issued for:', username, '| uid:', dbUser.uid);
    return redirect(`${frontendOrigin}/auth/complete?token=${encodeURIComponent(token)}`);
  });
