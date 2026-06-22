import { Elysia, status } from 'elysia';
import { authMacro } from '../../../guards/auth.macro';
import { KmitlRegModel } from './model';
import { KmitlRegService } from './service';
import { ldapErrorMessage } from '../../../services/ldap.service';

export const kmitlRegModule = new Elysia({ prefix: '/admin/kmitl-reg' })
  .use(authMacro)
  .use(KmitlRegModel)
  .guard({ isAuth: true, requireRole: 'SUPER_ADMIN' }, (app) => app

    .get('/students', async ({ query }) => {
      try {
        const result = await KmitlRegService.getStudents(query);
        return { success: true, ...result };
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    }, { query: 'kmitl-reg.StudentsQuery' })

    .get('/registrar/grade', async ({ query }) => {
      try {
        const result = await KmitlRegService.getStudentGrades(query);
        return { success: true, ...result };
      } catch (err: unknown) {
        return status(500, { success: false, message: String(err) });
      }
    }, { query: 'kmitl-reg.GradeQuery' })

    .get('/registrar/all-grades', ({ query }) => {
      const stream = KmitlRegService.streamAllGrades(query);
      return new Response(stream, {
        headers: {
          'Content-Type':  'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection':    'keep-alive',
        }
      });
    }, { query: 'kmitl-reg.RegistrarQuery' })

    .get('/registrar', async ({ query }) => {
      try {
        const result = await KmitlRegService.getRegistrarStudents(query);
        return { success: true, ...result };
      } catch (err: unknown) {
        return status(500, { success: false, message: String(err) });
      }
    }, { query: 'kmitl-reg.RegistrarQuery' })

    .get('/registrar/teach-table-batch', async ({ query }) => {
      try {
        let subjects: { subject_id: string; year: string; semester: string }[];
        try { subjects = JSON.parse(query.subjects); } catch { return status(400, { success: false, message: 'Invalid subjects JSON' }); }
        const data = await KmitlRegService.batchGetTeachTable(subjects);
        return { success: true, data };
      } catch (err: unknown) {
        return status(500, { success: false, message: String(err) });
      }
    }, { query: 'kmitl-reg.TeachBatchQuery' })

    .get('/student/:id', async ({ params }) => {
      try {
        const student = await KmitlRegService.getStudent(params.id);
        if (!student) return status(404, { success: false, message: 'Student not found' });
        return { success: true, student };
      } catch (err: unknown) {
        return status(500, { success: false, message: ldapErrorMessage(err) });
      }
    })
  );
