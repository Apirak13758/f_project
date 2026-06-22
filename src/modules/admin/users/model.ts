import { Elysia, t } from 'elysia';

// ── Query / body schemas for /admin/users/* ──

export const UserListQuery = t.Object({
  search:        t.Optional(t.String()),
  role:          t.Optional(t.Union([
    t.Literal('USER'), t.Literal('LECTURER'), t.Literal('DEVELOPER'),
    t.Literal('SECURITY'), t.Literal('STAFF'), t.Literal('ITSUPPORT'), t.Literal('ADMIN'), t.Literal('SUPER_ADMIN'), t.Literal('')
  ])),
  status:        t.Optional(t.Union([
    t.Literal('NORMAL'), t.Literal('SUSPENDED'),
    t.Literal('BANNED'), t.Literal('NOLOGIN'), t.Literal('')
  ])),
  sortColumn:    t.Optional(t.Union([
    t.Literal('username'), t.Literal('fullname'),
    t.Literal('lastseen'), t.Literal('')
  ])),
  sortDirection: t.Optional(t.Union([t.Literal('asc'), t.Literal('desc')])),
  page:          t.Optional(t.Numeric()),
  pageSize:      t.Optional(t.Numeric())
});
export type UserListQuery = typeof UserListQuery.static;

export const ChangeRoleBody = t.Object({
  username: t.String(),
  role:     t.Union([
    t.Literal('USER'), t.Literal('LECTURER'), t.Literal('DEVELOPER'),
    t.Literal('SECURITY'), t.Literal('STAFF'), t.Literal('ITSUPPORT'), t.Literal('ADMIN'), t.Literal('SUPER_ADMIN')
  ])
});
export type ChangeRoleBody = typeof ChangeRoleBody.static;

export const ChangeStatusBody = t.Object({
  username: t.String(),
  status:   t.Union([
    t.Literal('NORMAL'), t.Literal('SUSPENDED'),
    t.Literal('BANNED'), t.Literal('NOLOGIN')
  ])
});
export type ChangeStatusBody = typeof ChangeStatusBody.static;

// ── Named model registration ──

export const AdminUsersModel = new Elysia({ name: 'admin.users.model' })
  .model({
    'admin.users.UserListQuery':    UserListQuery,
    'admin.users.ChangeRoleBody':   ChangeRoleBody,
    'admin.users.ChangeStatusBody': ChangeStatusBody
  });
