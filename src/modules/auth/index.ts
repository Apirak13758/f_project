import { Elysia, status } from 'elysia';
import { jwtPlugin } from '../../plugins/jwt.plugin';
import { authMacro } from '../../guards/auth.macro';
import { AuthModel } from './model';
import { AuthService } from './service';
import { ssoModule } from './sso';

export const authModule = new Elysia({ prefix: '/auth' })
  .use(jwtPlugin)
  .use(AuthModel)
  .use(authMacro)
  .use(ssoModule)   // mounts at /auth/sso/* (login, callback, logout, complete)

  .get('/me', ({ authUser }) => {
    console.log('[AUTH/ME] Success, authUser:', authUser);
    return {
      success: true,
      user: authUser
    };
  }, { isAuth: true })

  .post(
    '/login',
    async ({ body, jwt, server, request }) => {
      console.log('[AUTH/LOGIN] Attempt for username:', body.username);
      try {
        const ipAddress = server?.requestIP(request)?.address ?? '';
        const userPayload = await AuthService.login(body.username, body.password, ipAddress);

        console.log('[AUTH/LOGIN] AuthService returned:', userPayload);

        if (!userPayload.isAllowed) {
          console.warn('[AUTH/LOGIN] User not allowed (non-NORMAL status):', body.username);
          return status(403, { success: false, message: 'Account is suspended or not active' });
        }

        const token = await jwt.sign({
          ...userPayload,
          exp: Math.floor(Date.now() / 1000) + 8 * 3600
        });

        console.log('[AUTH/LOGIN] Token signed OK for:', body.username);
        return {
          success: true,
          accessToken: token,
          user: userPayload
        };
      } catch (err) {
        console.error('[AUTH/LOGIN] Error:', err);
        return status(401, { success: false, message: 'Invalid username or password' });
      }
    },
    { body: 'auth.LoginBody' }
  );
