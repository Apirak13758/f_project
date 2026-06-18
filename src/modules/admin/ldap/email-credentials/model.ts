import { Elysia, t } from 'elysia';

export const SendCredentialBody = t.Object({
  email: t.String({ minLength: 1 }),
  username: t.String({ minLength: 1 }),
  password: t.String({ minLength: 1 }),
  firstname: t.Optional(t.String()),
  lastname: t.Optional(t.String()),
});
export type SendCredentialBody = typeof SendCredentialBody.static;

export const StartBatchBody = t.Object({
  batchName: t.String({ minLength: 1 }),
  items: t.Array(SendCredentialBody),
  delayMs: t.Optional(t.Numeric({ default: 1000 })), // delay between individual emails
  batchSize: t.Optional(t.Numeric({ default: 25 })), // emails per batch
  batchDelayMs: t.Optional(t.Numeric({ default: 2000 })), // delay between batches
});

export const EmailCredentialsModel = new Elysia({ name: 'admin.ldap.emailCredentials.model' })
  .model({
    'admin.ldap.credentials.SendBody': SendCredentialBody,
    'admin.ldap.credentials.StartBatchBody': StartBatchBody,
  });
