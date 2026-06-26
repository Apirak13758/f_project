import { Elysia, status } from 'elysia';
import { authMacro } from '../../../guards/auth.macro';
import { BroadcastModel } from './model';
import * as BroadcastService from './service';
import { insertLog } from '../../../services/log.service';

export const adminBroadcastModule = new Elysia({ prefix: '/admin/broadcast' })
  .use(authMacro)
  .use(BroadcastModel)
  .guard({ isAuth: true, requireFeature: 'email' }, (app) => app

    // ── Student list ──
    .get('/students', async ({ query }) => {
      const page = Math.max(1, Number(query.page) || 1);
      const pageSize = Math.min(50, Math.max(10, Number(query.pageSize) || 20));
      const result = await BroadcastService.getStudentList(page, pageSize);
      return { success: true, ...result };
    }, { query: 'admin.broadcast.StudentListQuery' })

    .post('/students/search', async ({ body }) => {
      if (body.query.length < 2) {
        return status(400, { success: false, message: 'Query must be at least 2 characters' });
      }
      const result = await BroadcastService.searchStudents(body.query);
      return { success: true, ...result };
    }, { body: 'admin.broadcast.StudentSearchBody' })

    // ── Groups ──
    .get('/groups', async () => {
      const groups = await BroadcastService.listGroups();
      return { success: true, groups };
    })

    .post('/groups/resolve', async ({ body }) => {
      const result = await BroadcastService.resolveGroupRecipients(body.groups);
      return { success: true, ...result };
    }, { body: 'admin.broadcast.GroupResolveBody' })

    // ── Templates (user-authored) ──
    .get('/templates', async () => {
      const result = await BroadcastService.listTemplates();
      return { success: true, ...result };
    })

    .get('/templates/:id', async ({ params }) => {
      try {
        const template = await BroadcastService.getTemplate(Number(params.id));
        return { success: true, template };
      } catch (err: unknown) {
        return status(404, { success: false, message: String((err as any)?.message ?? err) });
      }
    })

    .post('/templates', async ({ body, authUser }) => {
      try {
        const result = await BroadcastService.createTemplate(body, authUser.uid);
        await insertLog(authUser.uid, 'create_broadcast_template', { templateId: result.templateId, name: body.name });
        return { success: true, ...result };
      } catch (err: unknown) {
        return status(400, { success: false, message: String((err as any)?.message ?? err) });
      }
    }, { body: 'admin.broadcast.SaveTemplateBody' })

    .put('/templates/:id', async ({ params, body, authUser }) => {
      try {
        const result = await BroadcastService.updateTemplate(Number(params.id), body, authUser.uid);
        await insertLog(authUser.uid, 'update_broadcast_template', { templateId: result.templateId, name: body.name });
        return { success: true, ...result };
      } catch (err: unknown) {
        return status(400, { success: false, message: String((err as any)?.message ?? err) });
      }
    }, { body: 'admin.broadcast.SaveTemplateBody' })

    .delete('/templates/:id', async ({ params, authUser }) => {
      try {
        await BroadcastService.deleteTemplate(Number(params.id), authUser.uid);
        await insertLog(authUser.uid, 'delete_broadcast_template', { templateId: Number(params.id) });
        return { success: true, message: 'Template deleted' };
      } catch (err: unknown) {
        return status(404, { success: false, message: String((err as any)?.message ?? err) });
      }
    })

    // ── Stats ──
    .get('/stats', async () => {
      const stats = await BroadcastService.getQuickStats();
      return { success: true, stats };
    })

    // ── Drafts ──
    .get('/drafts', async ({ authUser }) => {
      const result = await BroadcastService.listDrafts(authUser.uid);
      return { success: true, ...result };
    })

    .post('/draft', async ({ body, authUser }) => {
      try {
        const result = await BroadcastService.saveDraft(body, authUser.uid);
        return { success: true, ...result };
      } catch (err: unknown) {
        return status(400, { success: false, message: String((err as any)?.message ?? err) });
      }
    }, { body: 'admin.broadcast.SaveDraftBody' })

    .post('/draft/auto', async ({ body, authUser }) => {
      const result = await BroadcastService.autoSaveDraft(body, authUser.uid);
      return { success: true, ...result };
    }, { body: 'admin.broadcast.SaveDraftBody' })

    .delete('/draft/:id', async ({ params, authUser }) => {
      try {
        await BroadcastService.deleteDraft(Number(params.id), authUser.uid);
        return { success: true, message: 'Draft deleted' };
      } catch (err: unknown) {
        return status(404, { success: false, message: String((err as any)?.message ?? err) });
      }
    })

    // ── Test send ──
    .post('/test', async ({ body }) => {
      const result = await BroadcastService.sendTestEmail(
        body.testEmail,
        body.subject,
        body.content,
        body.emailType
      );
      if (!result.success) {
        return status(500, { success: false, message: result.message ?? 'Send failed' });
      }
      return { success: true, message: 'Test email sent' };
    }, { body: 'admin.broadcast.TestSendBody' })

    // ── List broadcasts ──
    .get('/', async ({ query, authUser }) => {
      const result = await BroadcastService.listBroadcasts(query, authUser.uid);
      return { success: true, ...result };
    }, { query: 'admin.broadcast.BroadcastListQuery' })

    // ── Start broadcast ──
    .post('/', async ({ body, authUser }) => {
      try {
        const result = await BroadcastService.startBroadcast(body, authUser.uid);
        await insertLog(authUser.uid, 'start_broadcast', {
          broadcastId: result.broadcastId,
          batchId: result.batchId,
          subject: body.subject,
          recipientCount: result.recipientCount,
        });
        return { success: true, ...result };
      } catch (err: unknown) {
        return status(400, { success: false, message: String((err as any)?.message ?? err) });
      }
    }, { body: 'admin.broadcast.CreateBroadcastBody' })

    // ── Broadcast details ──
    .get('/:id', async ({ params }) => {
      try {
        const broadcast = await BroadcastService.getBroadcastDetails(Number(params.id));
        return { success: true, broadcast };
      } catch (err: unknown) {
        return status(404, { success: false, message: String((err as any)?.message ?? err) });
      }
    })

    // ── Progress (by batchId via query param or route param as batchId) ──
    .get('/:id/progress', async ({ params }) => {
      try {
        const progress = await BroadcastService.getBroadcastProgress(params.id);
        return { success: true, progress };
      } catch (err: unknown) {
        return status(404, { success: false, message: String((err as any)?.message ?? err) });
      }
    })

    // ── Cancel ──
    .post('/:id/cancel', async ({ params, authUser }) => {
      try {
        await BroadcastService.cancelBroadcast(Number(params.id));
        await insertLog(authUser.uid, 'cancel_broadcast', { broadcastId: Number(params.id) });
        return { success: true, message: 'Broadcast cancelled' };
      } catch (err: unknown) {
        return status(404, { success: false, message: String((err as any)?.message ?? err) });
      }
    })

    // ── Retry failed ──
    .post('/:id/retry', async ({ params, authUser }) => {
      try {
        const result = await BroadcastService.retryFailed(Number(params.id));
        await insertLog(authUser.uid, 'retry_broadcast', { broadcastId: Number(params.id), retried: result.retried });
        return { success: true, ...result };
      } catch (err: unknown) {
        return status(404, { success: false, message: String((err as any)?.message ?? err) });
      }
    })
  );
