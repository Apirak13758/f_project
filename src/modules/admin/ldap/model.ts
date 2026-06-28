import { Elysia, t } from 'elysia';

// ── TypeBox schemas for all LDAP admin endpoints ──

// Shared base
const ServerIdBody = { serverId: t.String() };
const UidBody      = { uid: t.String() };

// POST /account-action
export const AccountActionBody = t.Object({
  ...ServerIdBody,
  ...UidBody,
  action: t.Union([t.Literal('enable'), t.Literal('disable'), t.Literal('unlock')])
});
export type AccountActionBody = typeof AccountActionBody.static;

// Single user in a batch
const LdapUserEntry = t.Object({
  uid:                  t.String(),
  cn:                   t.String(),
  sn:                   t.Optional(t.String()),
  givenName:            t.Optional(t.String()),
  initials:             t.Optional(t.String()),
  title:                t.Optional(t.String()),
  displayName:          t.Optional(t.String()),
  mail:                 t.String(),
  password:             t.String(),
  activityName:         t.String(),
  activityYearInstance: t.Optional(t.String()),
  expireDate:           t.String(),
  targetOuDn:           t.Optional(t.String())
});

// POST /create/single
export const CreateSingleUserBody = t.Object({
  ...ServerIdBody,
  uid:                  t.String(),
  cn:                   t.String(),
  sn:                   t.Optional(t.String()),
  givenName:            t.Optional(t.String()),
  initials:             t.Optional(t.String()),
  title:                t.Optional(t.String()),
  displayName:          t.Optional(t.String()),
  mail:                 t.String(),
  password:             t.String(),
  activityName:         t.String(),
  activityYearInstance: t.Optional(t.String()),
  expireDate:           t.String(),
  targetOuDn:           t.Optional(t.String())
});
export type CreateSingleUserBody = typeof CreateSingleUserBody.static;

// POST /create/multiple
export const CreateMultipleUsersBody = t.Object({
  ...ServerIdBody,
  activityName:             t.String(),
  activityYearInstance:     t.Optional(t.String()),
  defaultExpireDate:        t.String(),
  generateMissingPasswords: t.Optional(t.Boolean()),
  users:                    t.Array(LdapUserEntry)
});
export type CreateMultipleUsersBody = typeof CreateMultipleUsersBody.static;

// POST /update
export const UpdateUserBody = t.Object({
  ...ServerIdBody,
  ...UidBody,
  cn:                t.Optional(t.String()),
  sn:                t.Optional(t.String()),
  givenName:         t.Optional(t.String()),
  displayName:       t.Optional(t.String()),
  mail:              t.Optional(t.String()),
  expireDate:        t.Optional(t.String()),
  passwordResetType: t.Optional(t.Union([
    t.Literal('none'),
    t.Literal('manual'),
    t.Literal('random')
  ])),
  newPassword: t.Optional(t.String())
});
export type UpdateUserBody = typeof UpdateUserBody.static;

// POST /change-password
export const ChangePasswordBody = t.Object({
  ...ServerIdBody,
  ...UidBody,
  newPassword: t.String()
});
export type ChangePasswordBody = typeof ChangePasswordBody.static;

// POST /delete
export const DeleteUserBody = t.Object({
  ...ServerIdBody,
  ...UidBody,
  confirmUid: t.String()
});
export type DeleteUserBody = typeof DeleteUserBody.static;

// POST /events/create
export const CreateEventBody = t.Object({
  ...ServerIdBody,
  eventName:   t.String(),
  eventNumber: t.Optional(t.String())
});
export type CreateEventBody = typeof CreateEventBody.static;

// POST /events/rename
export const RenameEventBody = t.Object({
  ...ServerIdBody,
  oldName: t.String(),
  newName: t.String()
});
export type RenameEventBody = typeof RenameEventBody.static;

// POST /events/rename-number
export const RenameEventNumberBody = t.Object({
  ...ServerIdBody,
  eventName:  t.String(),
  oldNumber:  t.String(),
  newNumber:  t.String()
});
export type RenameEventNumberBody = typeof RenameEventNumberBody.static;

// POST /events/delete
export const DeleteEventBody = t.Object({
  ...ServerIdBody,
  eventName: t.String()
});
export type DeleteEventBody = typeof DeleteEventBody.static;

// POST /events/delete-number  &  POST /events/add-number
export const EventNumberBody = t.Object({
  ...ServerIdBody,
  eventName:   t.String(),
  eventNumber: t.String()
});
export type EventNumberBody = typeof EventNumberBody.static;

// POST /groups/add-members  &  POST /groups/remove-members
export const GroupMembersBody = t.Object({
  ...ServerIdBody,
  groupCn:   t.String(),
  groupDn:   t.Optional(t.String()),  // preferred when available (AD-safe)
  memberDns: t.Array(t.String())
});
export type GroupMembersBody = typeof GroupMembersBody.static;

// POST /groups/delete
export const DeleteGroupBody = t.Object({
  ...ServerIdBody,
  groupCn: t.String(),
  groupDn: t.Optional(t.String())
});
export type DeleteGroupBody = typeof DeleteGroupBody.static;

// POST /groups/create
export const CreateGroupBody = t.Object({
  ...ServerIdBody,
  groupCn: t.String({ minLength: 1 })
});
export type CreateGroupBody = typeof CreateGroupBody.static;

// POST /lock-account
export const LockAccountBody = t.Object({
  ...ServerIdBody,
  ...UidBody,
  durationMinutes: t.Number({ minimum: 1 })
});
export type LockAccountBody = typeof LockAccountBody.static;

// POST /test-login
export const TestLoginBody = t.Object({
  ...ServerIdBody,
  username: t.String(),
  password: t.String()
});
export type TestLoginBody = typeof TestLoginBody.static;

// POST /bulk-update
export const BulkUpdateBody = t.Object({
  ...ServerIdBody,
  uids: t.Array(t.String()),
  changes: t.Object({
    cn:          t.Optional(t.String()),
    sn:          t.Optional(t.String()),
    givenName:   t.Optional(t.String()),
    displayName: t.Optional(t.String()),
    mail:        t.Optional(t.String())
  })
});
export type BulkUpdateBody = typeof BulkUpdateBody.static;

// POST /create-ou
export const CreateOuBody = t.Object({
  serverId:  t.String(),
  parentDn:  t.String(),
  ouName:    t.String()
});
export type CreateOuBody = typeof CreateOuBody.static;

// POST /create/service-account
export const CreateServiceAccountBody = t.Object({
  serverId:    t.String(),
  name:        t.String({ minLength: 1 }),
  description: t.Optional(t.String())
});
export type CreateServiceAccountBody = typeof CreateServiceAccountBody.static;

// POST /delete/service-account
export const DeleteServiceAccountBody = t.Object({
  serverId:   t.String(),
  sam:        t.String(),
  confirmSam: t.String()
});
export type DeleteServiceAccountBody = typeof DeleteServiceAccountBody.static;

// ── Named model registration ──

export const LdapAdminModel = new Elysia({ name: 'ldap.admin.model' })
  .model({
    'ldap.AccountAction':       AccountActionBody,
    'ldap.CreateSingleUser':    CreateSingleUserBody,
    'ldap.CreateMultipleUsers': CreateMultipleUsersBody,
    'ldap.UpdateUser':          UpdateUserBody,
    'ldap.ChangePassword':      ChangePasswordBody,
    'ldap.DeleteUser':          DeleteUserBody,
    'ldap.CreateEvent':         CreateEventBody,
    'ldap.RenameEvent':         RenameEventBody,
    'ldap.RenameEventNumber':   RenameEventNumberBody,
    'ldap.DeleteEvent':         DeleteEventBody,
    'ldap.EventNumber':         EventNumberBody,
    'ldap.GroupMembers':        GroupMembersBody,
    'ldap.DeleteGroup':         DeleteGroupBody,
    'ldap.CreateGroup':         CreateGroupBody,
    'ldap.LockAccount':         LockAccountBody,
    'ldap.TestLogin':           TestLoginBody,
    'ldap.BulkUpdate':          BulkUpdateBody,
    'ldap.CreateOu':            CreateOuBody,
    'ldap.CreateServiceAccount':  CreateServiceAccountBody,
    'ldap.DeleteServiceAccount':  DeleteServiceAccountBody
  });

// ── Re-export TypeScript interfaces from legacy model file ──
// ldap.service.ts still imports from models/ldap.model — these re-exports
// allow a future redirect without touching the service.
export type {
  LdapServerConfig,
  AccountStatus,
  ServerStatus,
  LdapUser,
  ProcessedLdapUser,
  CreateLdapUserRequest,
  UpdateLdapUserRequest,
  AccountActionRequest,
  CsvCreateRequest,
  LdapOperationResult,
  LdapOuNode
} from '../../../models/ldap.model';
