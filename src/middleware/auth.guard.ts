import { Elysia } from 'elysia';
import { jwt } from '@elysiajs/jwt';

/**
 * JWT Auth Guard Middleware
 * Verifies JWT token from Authorization header and attaches user payload
 */
export const authGuard = new Elysia({ name: 'auth-guard' })
  .use(
    jwt({
      name: 'jwt',
      secret: process.env.JWT_SECRET!
    })
  )
  .derive(async ({ jwt, request, set }) => {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      set.status = 401;
      throw new Error('Unauthorized: No token provided');
    }

    const token = authHeader.substring(7);
    const payload = await jwt.verify(token) as any;

    if (!payload) {
      set.status = 401;
      throw new Error('Unauthorized: Invalid token');
    }

    // Check expiration
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) {
      set.status = 401;
      throw new Error('Unauthorized: Token expired');
    }

    return {
      authUser: {
        uid: payload.uid || '',
        username: payload.id || '',
        name: payload.name || '',
        role: payload.role || '',
        dbRole: payload.dbRole || 'USER',
        isAllowed: payload.isAllowed || false
      }
    };
  });
