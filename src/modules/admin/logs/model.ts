import { Elysia, t } from 'elysia';

export const AdminLogsModel = new Elysia({ name: 'admin.logs.model' })
    .model({
        'admin.logs.QueryParams': t.Object({
            page:     t.Optional(t.Numeric({ minimum: 1, default: 1 })),
            pageSize: t.Optional(t.Numeric({ minimum: 1, maximum: 100, default: 25 })),
            action:   t.Optional(t.String()),
            userId:   t.Optional(t.String()),
            from:     t.Optional(t.String()),
            to:       t.Optional(t.String()),
        })
    });
