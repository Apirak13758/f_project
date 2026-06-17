import { Elysia, status } from 'elysia';
import { authMacro } from '../../../../guards/auth.macro';
import { EmailCredentialsModel } from './model';
import * as Service from './service';
import { insertLog } from '../../../../services/log.service';

export const adminEmailCredentialsModule = new Elysia({ prefix: '/admin/ldap/email-credentials' })
  .use(authMacro)
  .use(EmailCredentialsModel)
  // Credential sending is sensitive — restrict to full ADMIN.
  .guard({ isAuth: true, requireRole: 'ADMIN' }, (app) => app

    // ── Test SMTP connection ──
    .post('/test', async () => {
      const result = await Service.testEmailConnection();
      if (!result.success) {
        return status(500, { success: false, message: result.message ?? 'การเชื่อมต่อ Email ล้มเหลว' });
      }
      return { success: true, message: 'การเชื่อมต่อ Email สำเร็จ' };
    })

    // ── Send a single credential email ──
    .post('/send', async ({ body, authUser }) => {
      if (!Service.isValidCredentialEmail(body.email)) {
        return status(400, { success: false, message: 'Email ต้องเป็น @kmitl.ac.th หรือ @it.kmitl.ac.th เท่านั้น' });
      }

      const result = await Service.sendStudentCredentials(body);
      if (!result.success) {
        return status(500, { success: false, message: result.message ?? 'ไม่สามารถส่ง Email ได้' });
      }

      // Audit trail — note: never log the password.
      await insertLog(authUser.uid, 'send_credential_email', {
        email: body.email,
        username: body.username,
      });
      return { success: true, message: 'ส่ง Email สำเร็จ' };
    }, { body: 'admin.ldap.credentials.SendBody' })

    // ── Start a new batch ──
    .post('/batch', async ({ body, authUser }) => {
      const batch = await Service.startBatch(body, authUser.id);
      
      await insertLog(authUser.uid, 'start_credential_batch', {
        batchId: batch.id,
        batchName: batch.batchName,
        total: batch.totalEmails,
      });
      
      return { success: true, message: 'เริ่มต้นการส่ง Batch สำเร็จ', batch };
    }, { body: 'admin.ldap.credentials.StartBatchBody' })

    // ── Get recent batches ──
    .get('/batches', async () => {
      const batches = await Service.getRecentBatches(10);
      return { success: true, batches };
    })

    // ── Get specific batch details ──
    .get('/batch/:id', async ({ params: { id } }) => {
      const batchId = parseInt(id);
      if (isNaN(batchId)) return status(400, { success: false, message: 'Invalid batch ID' });
      
      const details = await Service.getBatchDetails(batchId);
      if (!details) return status(404, { success: false, message: 'Batch not found' });
      
      return { success: true, data: details };
    })
  );
