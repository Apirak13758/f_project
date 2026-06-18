import { db } from '../../../db';
import { siteBroadcasts, broadcastTemplates } from '../../../db/schema';
import { eq, and, gt, or, isNull, desc, sql } from 'drizzle-orm';
import type { CreateBroadcastBody, UpdateBroadcastBody, SaveTemplateBody, UpdateTemplateBody } from './model';

// ── Broadcasts ──

export async function listBroadcasts() {
  return db.select().from(siteBroadcasts).orderBy(desc(siteBroadcasts.createdAt));
}

export async function createBroadcast(body: CreateBroadcastBody, userId: string) {
  const [row] = await db.insert(siteBroadcasts).values({
    title: body.title,
    information: body.information,
    level: body.level,
    displayMode: body.displayMode ?? 'banner_only',
    dueDate: body.dueDate ? new Date(body.dueDate) : null,
    active: body.active ?? true,
    createdBy: userId,
  }).returning();
  return row;
}

export async function updateBroadcast(id: number, body: UpdateBroadcastBody) {
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (body.title !== undefined) patch.title = body.title;
  if (body.information !== undefined) patch.information = body.information;
  if (body.level !== undefined) patch.level = body.level;
  if (body.dueDate !== undefined) patch.dueDate = body.dueDate ? new Date(body.dueDate) : null;
  if (body.active !== undefined) patch.active = body.active;
  if (body.displayMode !== undefined) patch.displayMode = body.displayMode;

  const [row] = await db.update(siteBroadcasts)
    .set(patch)
    .where(eq(siteBroadcasts.id, id))
    .returning();
  return row;
}

export async function setBroadcastActive(id: number, active: boolean) {
  const [row] = await db.update(siteBroadcasts)
    .set({ active, updatedAt: new Date() })
    .where(eq(siteBroadcasts.id, id))
    .returning();
  return row;
}

export async function deleteBroadcast(id: number) {
  await db.delete(siteBroadcasts).where(eq(siteBroadcasts.id, id));
  return { success: true };
}

// Active = flagged active AND (no dueDate set OR not yet expired). Used by the public landing endpoint.
export async function getActiveBroadcasts() {
  return db.select({
    id: siteBroadcasts.id,
    title: siteBroadcasts.title,
    information: siteBroadcasts.information,
    level: siteBroadcasts.level,
    displayMode: siteBroadcasts.displayMode,
    dueDate: siteBroadcasts.dueDate,
  })
    .from(siteBroadcasts)
    .where(and(
      eq(siteBroadcasts.active, true),
      or(isNull(siteBroadcasts.dueDate), gt(siteBroadcasts.dueDate, sql`now()`)),
    ))
    .orderBy(desc(siteBroadcasts.createdAt));
}

// ── Templates ──

export async function listTemplates() {
  return db.select().from(broadcastTemplates).orderBy(desc(broadcastTemplates.createdAt));
}

export async function saveTemplate(body: SaveTemplateBody, userId: string) {
  const [row] = await db.insert(broadcastTemplates).values({
    name: body.name,
    title: body.title,
    information: body.information,
    level: body.level,
    createdBy: userId,
  }).returning();
  return row;
}

export async function updateTemplate(id: number, body: UpdateTemplateBody) {
  const patch: Record<string, unknown> = {};
  if (body.name !== undefined) patch.name = body.name;
  if (body.title !== undefined) patch.title = body.title;
  if (body.information !== undefined) patch.information = body.information;
  if (body.level !== undefined) patch.level = body.level;

  const [row] = await db.update(broadcastTemplates)
    .set(patch)
    .where(eq(broadcastTemplates.id, id))
    .returning();
  return row;
}

export async function deleteTemplate(id: number) {
  await db.delete(broadcastTemplates).where(eq(broadcastTemplates.id, id));
  return { success: true };
}
