import { Elysia, t } from 'elysia';
import { jwt } from '@elysiajs/jwt';

// TypeBox schema for JWT payload — single source of truth for type + runtime validation
export const JwtPayloadSchema = t.Object({
  id:        t.String(),   // sAMAccountName / username
  name:      t.String(),   // displayName from AD
  uid:       t.String(),   // UUID from PostgreSQL users table
  role:      t.String(),   // AD role: 'Staff' | 'Lecturer' | 'Student'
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

// Derive TypeScript type from TypeBox schema (single source of truth)
export type JwtPayload = typeof JwtPayloadSchema.static;

// Named plugin — Elysia deduplication ensures this runs ONCE regardless of how many modules import it
export const jwtPlugin = new Elysia({ name: 'jwt-plugin' })
  .use(
    jwt({
      name: 'jwt',
      secret: process.env.JWT_SECRET!,
      schema: JwtPayloadSchema   // makes jwt.verify() return JwtPayload | false (no `as any` needed)
    })
  );
