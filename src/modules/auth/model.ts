import { Elysia, t } from 'elysia';

// ── Request schemas ──

export const LoginBody = t.Object({
  username: t.String({ minLength: 1 }),
  password: t.String({ minLength: 1 })
});
export type LoginBody = typeof LoginBody.static;

// ── Response schemas ──

export const AuthUserPayload = t.Object({
  id:        t.String(),
  name:      t.String(),
  uid:       t.String(),
  role:      t.String(),
  dbRole:    t.Union([t.Literal('USER'), t.Literal('STAFF'), t.Literal('ADMIN')]),
  isAllowed: t.Boolean()
});
export type AuthUserPayload = typeof AuthUserPayload.static;

// ── Named model registration (reference injection) ──

export const AuthModel = new Elysia({ name: 'auth.model' })
  .model({
    'auth.LoginBody':      LoginBody,
    'auth.AuthUserPayload': AuthUserPayload
  });
