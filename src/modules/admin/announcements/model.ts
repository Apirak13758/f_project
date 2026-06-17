import { Elysia, t } from 'elysia';

// Website broadcast banner — request bodies & params.

export const DisplayMode = t.Union([t.Literal('banner_only'), t.Literal('auto_popup')]);

export const CreateBroadcastBody = t.Object({
  title: t.String({ minLength: 1, maxLength: 255 }),
  information: t.String({ minLength: 1 }),
  level: t.Union([t.Literal('warning'), t.Literal('danger')]),
  dueDate: t.Optional(t.String()), // ISO datetime string; omit/empty = no expiry
  active: t.Optional(t.Boolean()),
  displayMode: t.Optional(DisplayMode),
});
export type CreateBroadcastBody = typeof CreateBroadcastBody.static;

export const UpdateBroadcastBody = t.Object({
  title: t.Optional(t.String({ minLength: 1, maxLength: 255 })),
  information: t.Optional(t.String({ minLength: 1 })),
  level: t.Optional(t.Union([t.Literal('warning'), t.Literal('danger')])),
  dueDate: t.Optional(t.Union([t.String(), t.Null()])), // null = clear expiry
  active: t.Optional(t.Boolean()),
  displayMode: t.Optional(DisplayMode),
});
export type UpdateBroadcastBody = typeof UpdateBroadcastBody.static;

export const SetActiveBody = t.Object({
  active: t.Boolean(),
});
export type SetActiveBody = typeof SetActiveBody.static;

export const SaveTemplateBody = t.Object({
  name: t.String({ minLength: 1, maxLength: 255 }),
  title: t.String({ minLength: 1, maxLength: 255 }),
  information: t.String({ minLength: 1 }),
  level: t.Union([t.Literal('warning'), t.Literal('danger')]),
});
export type SaveTemplateBody = typeof SaveTemplateBody.static;

export const UpdateTemplateBody = t.Object({
  name: t.Optional(t.String({ minLength: 1, maxLength: 255 })),
  title: t.Optional(t.String({ minLength: 1, maxLength: 255 })),
  information: t.Optional(t.String({ minLength: 1 })),
  level: t.Optional(t.Union([t.Literal('warning'), t.Literal('danger')])),
});
export type UpdateTemplateBody = typeof UpdateTemplateBody.static;

export const IdParam = t.Object({ id: t.Numeric() });

export const AnnouncementModel = new Elysia({ name: 'admin.announcements.model' })
  .model({
    'admin.announcements.CreateBroadcastBody': CreateBroadcastBody,
    'admin.announcements.UpdateBroadcastBody': UpdateBroadcastBody,
    'admin.announcements.SetActiveBody': SetActiveBody,
    'admin.announcements.SaveTemplateBody': SaveTemplateBody,
    'admin.announcements.UpdateTemplateBody': UpdateTemplateBody,
  });
