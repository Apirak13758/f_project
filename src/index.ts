import { Elysia, t } from "elysia";
import { cors } from '@elysiajs/cors';
import { jwt } from '@elysiajs/jwt';
import { authenticateUser, searchADUsers } from './services/auth';

// Route imports (1 prefix = 1 file)
import { ldapRoutes } from './routes/admin/ldap.routes';
import { usersRoutes } from './routes/admin/users.routes';

const app = new Elysia()
  .use(cors())
  .use(
    jwt({
        name: 'jwt',
        secret: process.env.JWT_SECRET!
    })
  )
  .get("/", () => "Hello from SupportHub Elysia Backend!")

  // ── Auth Routes (/auth) ──
  .group('/auth', (app) => 
    app.post('/login', async ({ body, jwt, set, server, request }) => {
        try {
            const ipAddress = server?.requestIP(request)?.address || '';
            const { username, password } = body;
            
            const userPayload = await authenticateUser(username, password, ipAddress);
            
            // Generate JWT (8 hours expiry)
            const token = await jwt.sign({
                ...userPayload,
                exp: Math.floor(Date.now() / 1000) + 8 * 3600
            });
            
            return {
                success: true,
                accessToken: token,
                user: userPayload
            };
        } catch (error: any) {
            set.status = 401;
            return {
                success: false,
                message: error.message || 'Invalid Username or Password'
            };
        }
    }, {
        body: t.Object({
            username: t.String(),
            password: t.String()
        })
    })
  )

  // ── Users Search Routes (/users) ──
  .group('/users', (app) =>
    app.get('/search', async ({ query }) => {
        const q = (query.q as string) || '';
        if (q.length < 2) return { results: [] };
        
        const results = await searchADUsers(q);
        return { results };
    })
  )

  // ── Admin Routes (1 prefix = 1 file) ──
  .use(ldapRoutes)     // /admin/ldap/*
  .use(usersRoutes)    // /admin/users/*
  .listen(3000);

console.log(
  `🦊 Elysia is running at ${app.server?.hostname}:${app.server?.port}`
);
