import { Elysia, status } from 'elysia';
import { jwtPlugin } from '../../plugins/jwt.plugin';
import { AuthModel } from './model';
import { AuthService } from './service';

export const authModule = new Elysia({ prefix: '/auth' })
  .use(jwtPlugin)
  .use(AuthModel)
  .post(
    '/login',
    async ({ body, jwt, server, request }) => {
      try {
        const ipAddress = server?.requestIP(request)?.address ?? '';
        const userPayload = await AuthService.login(body.username, body.password, ipAddress);

        const token = await jwt.sign({
          ...userPayload,
          exp: Math.floor(Date.now() / 1000) + 8 * 3600
        });

        return {
          success: true,
          accessToken: token,
          user: userPayload
        };
      } catch {
        // Normalize error — do not leak raw LDAP/DB messages to the client
        return status(401, { success: false, message: 'Invalid username or password' });
      }
    },
    { body: 'auth.LoginBody' }
  );
