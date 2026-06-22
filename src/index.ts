import { Elysia } from "elysia";
import { cors } from '@elysiajs/cors';
import { dts } from 'elysia-remote-dts'
import { ip } from "elysia-ip";

// Modules (3-file pattern: controller / service / model)
import { authModule } from './modules/auth';
import { usersModule } from './modules/users';
import { ldapAdminModule } from './modules/admin/ldap';
import { dnsAdminModule } from './modules/admin/dns';
import { authentikAdminModule } from './modules/admin/authentik';
import { adminUsersModule } from './modules/admin/users';
import { kmitlRegModule } from './modules/admin/kmitl-reg';
import { adminLogsModule } from './modules/admin/logs';
import { adminBroadcastModule } from './modules/admin/broadcast';
import { startBroadcastWorker } from './modules/admin/broadcast/service';
import { adminEmailCredentialsModule } from './modules/admin/ldap/email-credentials';
import { adminAnnouncementsModule } from './modules/admin/announcements';
import { broadcastPublicModule } from './modules/broadcast-public';

const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173';

const app = new Elysia()
  .use(cors({
    origin: FRONTEND_ORIGIN,   // explicit origin required when credentials: true
    credentials: true,          // allow cookies / Authorization headers in browser requests
    allowedHeaders: ['Content-Type', 'Authorization'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  }))
  .use(process.env.NODE_ENV !== 'production' ? dts('./src/index.ts', {
    compilerOptions: {
      strict: false,
      noEmitOnError: false
    },
    resolve: true   // inline all external types so frontend src/server.ts is self-contained
  }) : (app: Elysia) => app)
  .use(ip({ headersOnly: true }))
  .get("/", () => "Hello from SupportHub Elysia Backend!")

  // ── Feature modules ──
  .use(authModule)          // POST /auth/login
  .use(usersModule)         // GET  /users/search
  .use(ldapAdminModule)     // /admin/ldap/* (protected: ADMIN only)
  .use(dnsAdminModule)      // /admin/dns/*  (protected: ADMIN only)
  .use(authentikAdminModule) // /admin/authentik/* (protected: ldap feature)
  .use(adminUsersModule)    // /admin/users/* (protected: ADMIN only)
  .use(kmitlRegModule)      // /admin/kmitl-reg/* (protected: SUPER_ADMIN only)
  .use(adminLogsModule)     // /admin/logs/*  (protected: ADMIN only)
  .use(adminBroadcastModule) // /admin/broadcast/* (protected: email feature)
  .use(adminEmailCredentialsModule) // /admin/ldap/email-credentials/* (protected: ADMIN only)
  .use(adminAnnouncementsModule) // /admin/announcements/* (protected: announcement feature)
  .use(broadcastPublicModule)    // /broadcast/active (public — landing banner)

  .onError(({ error, set }) => {
    console.error('[GLOBAL] Unhandled error:', error);
    set.status = 500;
    return { success: false, message: 'An unexpected error occurred. Please try again.' };
  })

  .listen(3000);

console.log(
  `🦊 Elysia is running at ${app.server?.hostname}:${app.server?.port}`
);

// Resilient email sending: recover any broadcasts stranded by a previous
// crash/restart, then keep sweeping for stuck jobs every 60s.
startBroadcastWorker();

// Export App type for Eden Treaty (consumed by frontend via elysia-remote-dts curl workflow)
export type App = typeof app;
