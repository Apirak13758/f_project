import { Elysia, status } from 'elysia';
import { randomBytes } from 'crypto';
import { AuthentikAuth, type AuthentikUser } from '../../../lib/authentik';
import { jwtPlugin } from '../../../plugins/jwt.plugin';
import { db } from '../../../db';
import { users } from '../../../db/schema';

// ─── Role Mapping ─────────────────────────────────────────────────────────────

type DbRole = 'USER' | 'LECTURER' | 'DEVELOPER' | 'SECURITY' | 'STAFF' | 'ITSUPPORT' | 'ADMIN';

function mapRole(groups: string[]): DbRole {
  const g = groups.map(s => s.toLowerCase());
  if (g.some(s => /admin/i.test(s)))       return 'ADMIN';
  if (g.some(s => /it.?support/i.test(s))) return 'ITSUPPORT';
  if (g.some(s => /staff|tech/i.test(s)))  return 'STAFF';
  if (g.some(s => /lecturer/i.test(s)))    return 'LECTURER';
  if (g.some(s => /developer/i.test(s)))   return 'DEVELOPER';
  if (g.some(s => /security/i.test(s)))    return 'SECURITY';
  return 'USER';
}

// ─── One-time code store (S3 fix: prevents JWT appearing in browser URL/history) ─
// Codes expire after 60 seconds; cleaned up lazily on each exchange attempt.

const codeStore = new Map<string, { token: string; exp: number }>();

function issueCode(token: string): string {
  const code = randomBytes(32).toString('hex');
  codeStore.set(code, { token, exp: Date.now() + 60_000 });
  return code;
}

function redeemCode(code: string): string | null {
  const entry = codeStore.get(code);
  codeStore.delete(code); // one-time use regardless
  if (!entry || Date.now() > entry.exp) return null;
  return entry.token;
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
  basePath:           '/sso',
  postLoginRedirect:  process.env.BACKEND_ORIGIN + '/auth/sso/complete',
  postLogoutRedirect: (process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173') + '/auth/logout-complete',
  allowHttp:          process.env.NODE_ENV !== 'production',
  prompt:             'consent',
});

// ─── SSO Module ───────────────────────────────────────────────────────────────

export const ssoModule = new Elysia()
  .use(authentik.plugin())
  .use(jwtPlugin)

  .get('/sso/complete', async ({ user, jwt, redirect, set }) => {
    const ssoUser = user as AuthentikUser | null;
    const frontendOrigin = process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173';

    if (!ssoUser) {
      set.status = 401;
      return { success: false, message: 'SSO authentication failed — no user session.' };
    }

    try {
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
        console.error('[SSO/COMPLETE] DB upsert returned no row');
        return redirect(`${frontendOrigin}/login?error=service_unavailable`);
      }

      if (dbUser.status !== 'NORMAL') {
        return redirect(`${frontendOrigin}/login?error=account_suspended`);
      }

      const payload = {
        id:        username,
        name:      ssoUser.name,
        uid:       dbUser.uid,
        role:      dbUser.role.toLowerCase(),
        dbRole:    dbUser.role,
        isAllowed: true,
        exp:       Math.floor(Date.now() / 1000) + 8 * 3600,
      };

      const token = await jwt.sign(payload);
      // Issue a short-lived one-time code instead of embedding the JWT in the URL.
      // Frontend exchanges the code via GET /auth/sso/exchange to get the token.
      const code = issueCode(token);
      return redirect(`${frontendOrigin}/auth/complete?code=${code}`);

    } catch (err) {
      console.error('[SSO/COMPLETE] Unhandled error:', err);
      return redirect(`${frontendOrigin}/login?error=service_unavailable`);
    }
  })

  // Exchange a one-time code for the JWT. Called server-side from the frontend.
  .get('/sso/exchange', ({ query, set }) => {
    const code = query.code as string | undefined;
    if (!code) {
      set.status = 400;
      return { success: false, message: 'Missing code parameter.' };
    }
    const token = redeemCode(code);
    if (!token) {
      set.status = 401;
      return { success: false, message: 'Invalid or expired code.' };
    }
    return { success: true, token };
  });
