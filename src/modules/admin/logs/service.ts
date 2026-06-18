import { db } from '../../../db';
import { userLogs, users } from '../../../db/schema';
import { eq, desc, and, gte, lte, count } from 'drizzle-orm';

interface LogsQueryParams {
    page?: number;
    pageSize?: number;
    action?: string;
    userId?: string;
    from?: string;
    to?: string;
}

export class AdminLogsService {
    static async getLogs(params: LogsQueryParams) {
        const page     = Math.max(1, params.page ?? 1);
        const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));
        const offset   = (page - 1) * pageSize;

        const conditions = [];
        if (params.action) conditions.push(eq(userLogs.action, params.action));
        if (params.userId) conditions.push(eq(userLogs.userId, params.userId));
        if (params.from)   conditions.push(gte(userLogs.createdAt, new Date(params.from)));
        if (params.to)     conditions.push(lte(userLogs.createdAt, new Date(params.to)));

        const where = conditions.length > 0 ? and(...conditions) : undefined;

        const [rows, [{ value: totalCount }]] = await Promise.all([
            db.select({
                id:        userLogs.id,
                userId:    userLogs.userId,
                username:  users.username,
                action:    userLogs.action,
                details:   userLogs.details,
                createdAt: userLogs.createdAt,
            })
            .from(userLogs)
            .leftJoin(users, eq(userLogs.userId, users.uid))
            .where(where)
            .orderBy(desc(userLogs.createdAt))
            .limit(pageSize)
            .offset(offset),

            db.select({ value: count() })
            .from(userLogs)
            .where(where),
        ]);

        const totalPages = Math.max(1, Math.ceil(Number(totalCount) / pageSize));

        return {
            logs: rows.map(r => ({
                ...r,
                createdAt: r.createdAt?.toISOString() ?? null,
            })),
            pagination: {
                currentPage: page,
                totalPages,
                totalCount:  Number(totalCount),
                pageSize,
            },
        };
    }
}
