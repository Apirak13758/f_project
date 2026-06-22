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
  dbRole:    t.Union([
    t.Literal('USER'),
    t.Literal('LECTURER'),
    t.Literal('DEVELOPER'),
    t.Literal('SECURITY'),
    t.Literal('STAFF'),
    t.Literal('ITSUPPORT'),
    t.Literal('ADMIN'),
    t.Literal('SUPER_ADMIN'),
  ]),
  isAllowed: t.Boolean()
});
export type AuthUserPayload = typeof AuthUserPayload.static;

// ── Named model registration (reference injection) ──

export const SsoExchangeBody = t.Object({
  code:  t.Optional(t.String()),
  token: t.Optional(t.String())
});
export type SsoExchangeBody = typeof SsoExchangeBody.static;

export const AuthModel = new Elysia({ name: 'auth.model' })
  .model({
    'auth.LoginBody':       LoginBody,
    'auth.AuthUserPayload': AuthUserPayload,
    'auth.SsoExchangeBody': SsoExchangeBody
  });
