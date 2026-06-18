import { Elysia } from 'elysia';
import { getActiveBroadcasts } from '../admin/announcements/service';

// Public (no auth) — the landing page reads currently-active broadcast banners.
export const broadcastPublicModule = new Elysia({ prefix: '/broadcast' })
  .get('/active', async () => {
    const broadcasts = await getActiveBroadcasts();
    return { success: true, broadcasts };
  });
