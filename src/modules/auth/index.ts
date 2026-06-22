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
    return {
      success: true,
      user: authUser
    };
  }, { isAuth: true })

  .post('/logout', ({ cookie: { token }, redirect }) => {
    token.remove();
    return redirect(process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173');
  })

  .post(
    '/login',
    async ({ body, jwt, server, request }) => {
      try {
        const ipAddress = server?.requestIP(request)?.address ?? '';
        const userPayload = await AuthService.login(body.username, body.password, ipAddress);

        if (!userPayload.isAllowed) {
          return status(403, { success: false, message: 'Account is suspended or not active' });
        }

        const token = await jwt.sign({
          ...userPayload,
          exp: Math.floor(Date.now() / 1000) + 8 * 3600
        });

        return {
          success: true,
          accessToken: token,
          user: userPayload
        };
      } catch (err) {
        return status(401, { success: false, message: 'Invalid username or password' });
      }
    },
    { body: 'auth.LoginBody' }
  );
