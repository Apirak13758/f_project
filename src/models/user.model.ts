// ── User Role Enum ──
export type UserRole = 'USER' | 'LECTURER' | 'DEVELOPER' | 'SECURITY' | 'STAFF' | 'ITSUPPORT' | 'ADMIN' | 'SUPER_ADMIN';

// ── User Status Enum ──
export type UserStatus = 'NORMAL' | 'SUSPENDED' | 'BANNED' | 'NOLOGIN';

// ── User (from PostgreSQL) ──
export interface DbUser {
  uid: string;
  username: string;
  firstname: string;
  lastname: string;
  role: UserRole;
  status: UserStatus;
  lastSeen: Date;
  lastIp: string | null;
  createdAt: Date;
  updatedAt: Date;
}

// ── User List Filters ──
export interface UserListFilters {
  searchTerm?: string;
  role?: UserRole | '';
  status?: UserStatus | '';
  sortColumn?: 'username' | 'fullname' | 'lastseen' | '';
  sortDirection?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

// ── Paginated Result ──
export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalCount: number;
    pageSize: number;
  };
}
