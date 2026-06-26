import { Elysia, t } from 'elysia';

export const CreateBroadcastBody = t.Object({
  subject: t.String({ minLength: 1 }),
  contentHtml: t.Optional(t.String()),
  contentPlain: t.Optional(t.String()),
  recipients: t.Union([t.Literal('all'), t.Array(t.String())]),
  emailType: t.Union([t.Literal('html'), t.Literal('plain'), t.Literal('both')]),
});
export type CreateBroadcastBody = typeof CreateBroadcastBody.static;

export const SaveDraftBody = t.Object({
  subject: t.Optional(t.String()),
  contentHtml: t.Optional(t.String()),
  contentPlain: t.Optional(t.String()),
  recipients: t.Optional(t.Union([t.Literal('all'), t.Array(t.String())])),
  emailType: t.Optional(t.Union([t.Literal('html'), t.Literal('plain'), t.Literal('both')])),
  draftId: t.Optional(t.Numeric()),
});
export type SaveDraftBody = typeof SaveDraftBody.static;

export const BroadcastListQuery = t.Object({
  page: t.Optional(t.Numeric()),
  pageSize: t.Optional(t.Numeric()),
  status: t.Optional(t.String()),
});
export type BroadcastListQuery = typeof BroadcastListQuery.static;

export const StudentListQuery = t.Object({
  page: t.Optional(t.Numeric()),
  pageSize: t.Optional(t.Numeric()),
});
export type StudentListQuery = typeof StudentListQuery.static;

export const StudentSearchBody = t.Object({
  query: t.String({ minLength: 2 }),
});
export type StudentSearchBody = typeof StudentSearchBody.static;

export const TestSendBody = t.Object({
  testEmail: t.String(),
  subject: t.String(),
  content: t.String(),
  emailType: t.Union([t.Literal('html'), t.Literal('plain')]),
});
export type TestSendBody = typeof TestSendBody.static;

export const GroupResolveBody = t.Object({
  groups: t.Array(t.String()),
});
export type GroupResolveBody = typeof GroupResolveBody.static;

export const SaveTemplateBody = t.Object({
  name: t.String({ minLength: 1 }),
  subject: t.String({ minLength: 1 }),
  contentHtml: t.Optional(t.String()),
  contentPlain: t.Optional(t.String()),
  emailType: t.Union([t.Literal('html'), t.Literal('plain'), t.Literal('both')]),
  variables: t.Optional(t.Array(t.String())),
});
export type SaveTemplateBody = typeof SaveTemplateBody.static;

export const BroadcastModel = new Elysia({ name: 'admin.broadcast.model' })
  .model({
    'admin.broadcast.CreateBroadcastBody': CreateBroadcastBody,
    'admin.broadcast.SaveDraftBody': SaveDraftBody,
    'admin.broadcast.BroadcastListQuery': BroadcastListQuery,
    'admin.broadcast.StudentListQuery': StudentListQuery,
    'admin.broadcast.StudentSearchBody': StudentSearchBody,
    'admin.broadcast.TestSendBody': TestSendBody,
    'admin.broadcast.GroupResolveBody': GroupResolveBody,
    'admin.broadcast.SaveTemplateBody': SaveTemplateBody,
  });
