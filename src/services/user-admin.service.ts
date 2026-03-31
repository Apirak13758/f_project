import { db } from '../db/index';
import { users } from '../db/schema';
import { eq, like, or, sql, asc, desc } from 'drizzle-orm';
import type { UserListFilters, PaginatedResult, DbUser } from '../models/user.model';

/** Get paginated list of users with filters */
export async function getUsers(filters: UserListFilters): Promise<PaginatedResult<DbUser>> {
  const page = filters.page || 1;
  const pageSize = filters.pageSize || 20;
  const offset = (page - 1) * pageSize;

  // Build where conditions
  const conditions: any[] = [];

  if (filters.searchTerm) {
    const term = `%${filters.searchTerm}%`;
    conditions.push(
      or(
        like(users.username, term),
        like(users.firstname, term),
        like(users.lastname, term)
      )
    );
  }

  if (filters.role) {
    conditions.push(eq(users.role, filters.role));
  }

  if (filters.status) {
    conditions.push(eq(users.status, filters.status));
  }

  // Build query
  let query = db.select().from(users);
  
  if (conditions.length > 0) {
    // @ts-ignore - drizzle typing
    query = query.where(sql`${conditions.reduce((acc, cond, i) => i === 0 ? cond : sql`${acc} AND ${cond}`)}`);
  }

  // Sorting
  const sortCol = filters.sortColumn || 'username';
  const sortDir = filters.sortDirection || 'asc';
  const sortFn = sortDir === 'asc' ? asc : desc;
  
  switch (sortCol) {
    case 'username':
      query = query.orderBy(sortFn(users.username)) as any;
      break;
    case 'lastseen':
      query = query.orderBy(sortFn(users.lastSeen)) as any;
      break;
    case 'fullname':
      query = query.orderBy(sortFn(users.firstname)) as any;
      break;
    default:
      query = query.orderBy(sortFn(users.username)) as any;
  }

  // Count total
  let countQuery = db.select({ count: sql<number>`count(*)` }).from(users);
  if (conditions.length > 0) {
    // @ts-ignore
    countQuery = countQuery.where(sql`${conditions.reduce((acc, cond, i) => i === 0 ? cond : sql`${acc} AND ${cond}`)}`);
  }
  const countResult = await countQuery;
  const totalCount = Number(countResult[0]?.count || 0);

  // Execute paginated query
  const data = await (query as any).limit(pageSize).offset(offset);

  return {
    data: data as DbUser[],
    pagination: {
      currentPage: page,
      totalPages: Math.ceil(totalCount / pageSize),
      totalCount,
      pageSize
    }
  };
}

/** Change user role */
export async function changeRole(userId: string, newRole: 'USER' | 'STAFF' | 'ADMIN') {
  const result = await db.update(users)
    .set({ role: newRole, updatedAt: new Date() })
    .where(eq(users.uid, userId))
    .returning();

  if (result.length === 0) {
    throw new Error('ไม่พบผู้ใช้งาน');
  }

  return { success: true, message: 'เปลี่ยนบทบาทเรียบร้อย' };
}

/** Change user status */
export async function changeStatus(userId: string, newStatus: 'NORMAL' | 'SUSPENDED' | 'BANNED' | 'NOLOGIN') {
  const result = await db.update(users)
    .set({ status: newStatus, updatedAt: new Date() })
    .where(eq(users.uid, userId))
    .returning();

  if (result.length === 0) {
    throw new Error('ไม่พบผู้ใช้งาน');
  }

  return { success: true, message: 'เปลี่ยนสถานะเรียบร้อย' };
}
