import { Elysia, status } from 'elysia';
import { authMacro } from '../../../guards/auth.macro';
import { AdminLogsModel } from './model';
import { AdminLogsService } from './service';

export const adminLogsModule = new Elysia({ prefix: '/admin/logs' })
    .use(authMacro)
    .use(AdminLogsModel)
    .guard({ isAuth: true, requireFeature: 'logs' }, (app) => app

        .get('/', async ({ query }) => {
            try {
                const result = await AdminLogsService.getLogs(query);
                return { success: true, ...result };
            } catch (err: unknown) {
                return status(500, {
                    success: false,
                    message: String(err instanceof Error ? err.message : err),
                    logs: [],
                    pagination: { currentPage: 1, totalPages: 1, totalCount: 0, pageSize: 25 },
                });
            }
        }, { query: 'admin.logs.QueryParams' })
    );
