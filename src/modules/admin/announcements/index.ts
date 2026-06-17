import { Elysia, status, t } from 'elysia';
import { authMacro } from '../../../guards/auth.macro';
import { AnnouncementModel } from './model';
import * as service from './service';
import { insertLog } from '../../../services/log.service';

export const adminAnnouncementsModule = new Elysia({ prefix: '/admin/announcements' })
  .use(authMacro)
  .use(AnnouncementModel)
  // Website broadcast banners — shared by DEVELOPER / ITSUPPORT / ADMIN via the `announcement` feature.
  .guard({ isAuth: true, requireFeature: 'announcement' }, (app) => app

    .get('/', async () => {
      const broadcasts = await service.listBroadcasts();
      return { success: true, broadcasts };
    })

    .post('/', async ({ body, authUser }) => {
      const broadcast = await service.createBroadcast(body, authUser.uid);
      await insertLog(authUser.uid, 'create_broadcast', { id: broadcast?.id, title: body.title });
      return { success: true, broadcast };
    }, { body: 'admin.announcements.CreateBroadcastBody' })

    .patch('/:id', async ({ params, body, authUser }) => {
      const broadcast = await service.updateBroadcast(params.id, body);
      if (!broadcast) return status(404, { success: false, message: 'ไม่พบ broadcast' });
      await insertLog(authUser.uid, 'update_broadcast', { id: params.id });
      return { success: true, broadcast };
    }, { params: t.Object({ id: t.Numeric() }), body: 'admin.announcements.UpdateBroadcastBody' })

    .post('/:id/active', async ({ params, body, authUser }) => {
      const broadcast = await service.setBroadcastActive(params.id, body.active);
      if (!broadcast) return status(404, { success: false, message: 'ไม่พบ broadcast' });
      await insertLog(authUser.uid, 'toggle_broadcast', { id: params.id, active: body.active });
      return { success: true, broadcast };
    }, { params: t.Object({ id: t.Numeric() }), body: 'admin.announcements.SetActiveBody' })

    .delete('/:id', async ({ params, authUser }) => {
      await service.deleteBroadcast(params.id);
      await insertLog(authUser.uid, 'delete_broadcast', { id: params.id });
      return { success: true };
    }, { params: t.Object({ id: t.Numeric() }) })

    // ── Templates ──

    .get('/templates', async () => {
      const templates = await service.listTemplates();
      return { success: true, templates };
    })

    .post('/templates', async ({ body, authUser }) => {
      const template = await service.saveTemplate(body, authUser.uid);
      await insertLog(authUser.uid, 'save_broadcast_template', { id: template?.id, name: body.name });
      return { success: true, template };
    }, { body: 'admin.announcements.SaveTemplateBody' })

    .patch('/templates/:id', async ({ params, body, authUser }) => {
      const template = await service.updateTemplate(params.id, body);
      if (!template) return status(404, { success: false, message: 'ไม่พบ template' });
      await insertLog(authUser.uid, 'update_broadcast_template', { id: params.id });
      return { success: true, template };
    }, { params: t.Object({ id: t.Numeric() }), body: 'admin.announcements.UpdateTemplateBody' })

    .delete('/templates/:id', async ({ params, authUser }) => {
      await service.deleteTemplate(params.id);
      await insertLog(authUser.uid, 'delete_broadcast_template', { id: params.id });
      return { success: true };
    }, { params: t.Object({ id: t.Numeric() }) })
  );
