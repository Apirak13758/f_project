import { Elysia, t } from 'elysia';

// GET /user-events/:username
export const UserEventsQuery = t.Object({
  page:     t.Optional(t.Numeric({ default: 1 })),
  pageSize: t.Optional(t.Numeric({ default: 20 })),
  action:   t.Optional(t.String())
});
export type UserEventsQuery = typeof UserEventsQuery.static;

// DELETE /user-mfa/:deviceType/:deviceId
export const DeleteMfaParams = t.Object({
  deviceType: t.String(),
  deviceId:   t.String()
});
export type DeleteMfaParams = typeof DeleteMfaParams.static;

export const AuthentikAdminModel = new Elysia({ name: 'authentik.admin.model' })
  .model({
    'authentik.UserEventsQuery': UserEventsQuery,
    'authentik.DeleteMfaParams': DeleteMfaParams
  });
