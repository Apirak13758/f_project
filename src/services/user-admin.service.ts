import { db } from '../db/index';
import { users } from '../db/schema';
import { eq, like, or, and, sql, asc, desc, type SQL } from 'drizzle-orm';
import type { UserListFilters, PaginatedResult, DbUser } from '../models/user.model';

/** Get paginated list of users with filters */
export async function getUsers(filters: UserListFilters): Promise<PaginatedResult<DbUser>> {
  const page = filters.page || 1;
  const pageSize = filters.pageSize || 20;
  const offset = (page - 1) * pageSize;

  // Build where conditions
  const conditions: SQL[] = [];

  if (filters.searchTerm) {
    const term = `%${filters.searchTerm}%`;
    const searchCondition = or(
      like(users.username, term),
      like(users.firstname, term),
      like(users.lastname, term)
    );
    if (searchCondition) conditions.push(searchCondition);
  }

  if (filters.role) {
    conditions.push(eq(users.role, filters.role));
  }

  if (filters.status) {
    conditions.push(eq(users.status, filters.status));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  // Sorting
  const sortCol = filters.sortColumn || 'username';
  const sortDir = filters.sortDirection || 'asc';
  const sortFn = sortDir === 'asc' ? asc : desc;
  
  let orderByClause;
  switch (sortCol) {
    case 'username':
      orderByClause = sortFn(users.username);
      break;
    case 'lastseen':
      orderByClause = sortFn(users.lastSeen);
      break;
    case 'fullname':
      orderByClause = sortFn(users.firstname);
      break;
    default:
      orderByClause = sortFn(users.username);
  }

  // Count total
  const countResult = await db
    .select({ count: sql<number>`count(*)` })
    .from(users)
    .where(whereClause);
  const totalCount = Number(countResult[0]?.count || 0);

  // Execute paginated query
  const data = await db
    .select()
    .from(users)
    .where(whereClause)
    .orderBy(orderByClause)
    .limit(pageSize)
    .offset(offset);

  return {
    data: data as DbUser[],
    pagination: {
      currentPage: page,
      totalPages: Math.ceil(totalCount / pageSize) || 1,
      totalCount,
      pageSize
    }
  };
}

/** Change user role (by username, not UUID) */
export async function changeRole(username: string, newRole: 'USER' | 'LECTURER' | 'DEVELOPER' | 'SECURITY' | 'STAFF' | 'ITSUPPORT' | 'ADMIN' | 'SUPER_ADMIN') {
  const result = await db.update(users)
    .set({ role: newRole, updatedAt: new Date() })
    .where(eq(users.username, username))
    .returning();

  if (result.length === 0) {
    throw new Error('ไม่พบผู้ใช้งาน');
  }

  return { success: true, message: `เปลี่ยนบทบาท ${username} เป็น ${newRole} เรียบร้อย` };
}

/** Change user status (by username, not UUID) */
export async function changeStatus(username: string, newStatus: 'NORMAL' | 'SUSPENDED' | 'BANNED' | 'NOLOGIN') {
  const result = await db.update(users)
    .set({ status: newStatus, updatedAt: new Date() })
    .where(eq(users.username, username))
    .returning();

  if (result.length === 0) {
    throw new Error('ไม่พบผู้ใช้งาน');
  }

  return { success: true, message: `เปลี่ยนสถานะ ${username} เป็น ${newStatus} เรียบร้อย` };
}
