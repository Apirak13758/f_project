import { db } from '../../../db';
import { emailBroadcasts, emailBroadcastLogs } from '../../../db/schema';
import { eq, and, inArray, notInArray, desc, count, sql } from 'drizzle-orm';
import * as ldapService from '../../../services/ldap.service';
import * as mailService from '../../../services/mail.service';
import type { CreateBroadcastBody, SaveDraftBody, BroadcastListQuery, StudentListQuery } from './model';

// ── Types ──

export interface BroadcastRecipient {
  email: string;
  name: string;
  username: string;
}

const BATCH_SIZE = 25;
const EMAIL_DELAY_MS = 500;
const BATCH_DELAY_MS = 2000;

// ── Background worker tuning ──
const STALE_BROADCAST_MS = 60_000;          // only auto-resume broadcasts idle at least this long
const activeBroadcasts = new Set<number>(); // broadcastIds processing in THIS process (de-dupe guard)

// ── Personalization ──

function personalizeContent(content: string, name: string): string {
  return content
    .replace(/\{name\}/g, name)
    .replace(/\{recipient_name\}/g, name)
    .replace(/\{date\}/g, new Date().toLocaleDateString('th-TH'))
    .replace(/\{datetime\}/g, new Date().toLocaleString('th-TH'));
}

function generateBatchId(): string {
  const ts = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
  const rand = Math.random().toString(36).slice(2, 10);
  return `batch_${ts}_${rand}`;
}

// ── Student helpers ──

export async function getStudentList(page: number, pageSize: number) {
  try {
    const allUsers = await ldapService.getUsers('itkmitl');
    const students = allUsers.filter(u =>
      u.dn?.includes('Student') &&
      !u.accountStatus.isDisabled &&
      u.mail
    );

    const total = students.length;
    const offset = (page - 1) * pageSize;
    const paged = students.slice(offset, offset + pageSize);

    return {
      students: paged.map(s => ({
        uid: s.uid,
        displayName: s.displayName || s.cn || '',
        email: s.mail || '',
        isDisabled: s.accountStatus.isDisabled,
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      }
    };
  } catch {
    return { students: [], pagination: { page, pageSize, total: 0, totalPages: 0 } };
  }
}

export async function searchStudents(query: string) {
  try {
    const allUsers = await ldapService.getUsers('itkmitl');
    const q = query.toLowerCase();
    const matches = allUsers
      .filter(u =>
        u.dn?.includes('Student') &&
        !u.accountStatus.isDisabled &&
        u.mail
      )
      .filter(u => {
        const searchable = [u.uid, u.displayName, u.cn, u.givenName, u.sn, u.mail]
          .join(' ').toLowerCase();
        return searchable.includes(q);
      })
      .slice(0, 20)
      .map(s => ({
        uid: s.uid,
        displayName: s.displayName || s.cn || '',
        email: s.mail || '',
        isDisabled: s.accountStatus.isDisabled,
      }));

    return { students: matches, total: matches.length };
  } catch {
    return { students: [], total: 0 };
  }
}

export async function getStudentCount() {
  try {
    const allUsers = await ldapService.getUsers('itkmitl');
    return allUsers.filter(u => u.dn?.includes('Student') && !u.accountStatus.isDisabled && u.mail).length;
  } catch {
    return 0;
  }
}

// ── Resolve recipients ──

async function resolveRecipients(recipients: 'all' | string[]): Promise<BroadcastRecipient[]> {
  const allUsers = await ldapService.getUsers('itkmitl');
  const students = allUsers.filter(u =>
    u.dn?.includes('Student') &&
    !u.accountStatus.isDisabled &&
    u.mail
  );

  let resolved: BroadcastRecipient[] = [];

  if (recipients === 'all') {
    resolved = students.map(s => ({
      email: s.mail!,
      name: s.displayName || s.cn || s.mail!,
      username: s.uid,
    }));
  } else {
    const byUid = new Map(students.map(s => [s.uid, s]));
    const byEmail = new Map(students.map(s => [s.mail!, s]));

    for (const r of recipients) {
      const student = byUid.get(r) ?? byEmail.get(r);
      if (student?.mail) {
        resolved.push({
          email: student.mail,
          name: student.displayName || student.cn || student.mail,
          username: student.uid,
        });
      } else if (r.includes('@')) {
        resolved.push({ email: r, name: r, username: r.split('@')[0] });
      }
    }
  }

  // deduplicate by email
  const seen = new Set<string>();
  return resolved.filter(r => {
    if (seen.has(r.email)) return false;
    seen.add(r.email);
    return true;
  });
}

// ── Broadcast CRUD ──

export async function listBroadcasts(query: BroadcastListQuery, _userId: string) {
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(50, Math.max(10, query.pageSize ?? 20));
  const offset = (page - 1) * pageSize;

  try {
    const rows = await db
      .select()
      .from(emailBroadcasts)
      .where(notInArray(emailBroadcasts.status, ['draft', 'auto_draft']))
      .orderBy(desc(emailBroadcasts.createdAt))
      .limit(pageSize)
      .offset(offset);

    const [{ total }] = await db
      .select({ total: count() })
      .from(emailBroadcasts)
      .where(notInArray(emailBroadcasts.status, ['draft', 'auto_draft']));

    return {
      broadcasts: rows.map(r => ({ ...r, recipients: undefined })),
      pagination: { page, pageSize, total: Number(total), totalPages: Math.ceil(Number(total) / pageSize) },
    };
  } catch {
    return { broadcasts: [], pagination: { page, pageSize, total: 0, totalPages: 0 } };
  }
}

export async function listDrafts(userId: string) {
  try {
    const rows = await db
      .select({
        id: emailBroadcasts.id,
        subject: emailBroadcasts.subject,
        recipientCount: emailBroadcasts.recipientCount,
        emailType: emailBroadcasts.emailType,
        status: emailBroadcasts.status,
        createdAt: emailBroadcasts.createdAt,
        updatedAt: emailBroadcasts.updatedAt,
      })
      .from(emailBroadcasts)
      .where(
        and(
          eq(emailBroadcasts.createdBy, userId),
          inArray(emailBroadcasts.status, ['draft', 'auto_draft'])
        )
      )
      .orderBy(desc(emailBroadcasts.updatedAt));

    return { drafts: rows };
  } catch {
    return { drafts: [] };
  }
}

export async function saveDraft(body: SaveDraftBody, userId: string) {
  const subject = body.subject?.trim() || '';
  const recipientCount = Array.isArray(body.recipients) ? body.recipients.length : 0;
  const recipientsJson = body.recipients ?? [];

  if (body.draftId) {
    const [updated] = await db
      .update(emailBroadcasts)
      .set({
        subject: subject || 'Untitled Draft',
        contentHtml: body.contentHtml ?? '',
        contentPlain: body.contentPlain ?? '',
        recipients: recipientsJson,
        recipientCount,
        emailType: body.emailType ?? 'html',
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(emailBroadcasts.id, body.draftId),
          eq(emailBroadcasts.createdBy, userId),
          inArray(emailBroadcasts.status, ['draft', 'auto_draft'])
        )
      )
      .returning({ id: emailBroadcasts.id });

    if (!updated) throw new Error('Draft not found');
    return { draftId: updated.id };
  }

  const [inserted] = await db
    .insert(emailBroadcasts)
    .values({
      subject: subject || 'Untitled Draft',
      contentHtml: body.contentHtml ?? '',
      contentPlain: body.contentPlain ?? '',
      recipients: recipientsJson,
      recipientCount,
      emailType: body.emailType ?? 'html',
      status: 'draft',
      createdBy: userId,
    })
    .returning({ id: emailBroadcasts.id });

  return { draftId: inserted.id };
}

export async function autoSaveDraft(body: SaveDraftBody, userId: string) {
  if (!body.subject && !body.contentHtml && !body.contentPlain) {
    return { saved: false };
  }

  const recipientCount = Array.isArray(body.recipients) ? body.recipients.length : 0;

  const existing = await db
    .select({ id: emailBroadcasts.id })
    .from(emailBroadcasts)
    .where(and(eq(emailBroadcasts.createdBy, userId), eq(emailBroadcasts.status, 'auto_draft')))
    .orderBy(desc(emailBroadcasts.updatedAt))
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(emailBroadcasts)
      .set({
        subject: body.subject?.trim() || 'Auto-saved Draft',
        contentHtml: body.contentHtml ?? '',
        contentPlain: body.contentPlain ?? '',
        recipients: body.recipients ?? [],
        recipientCount,
        emailType: body.emailType ?? 'html',
        updatedAt: new Date(),
      })
      .where(eq(emailBroadcasts.id, existing[0].id));
  } else {
    await db.insert(emailBroadcasts).values({
      subject: body.subject?.trim() || 'Auto-saved Draft',
      contentHtml: body.contentHtml ?? '',
      contentPlain: body.contentPlain ?? '',
      recipients: body.recipients ?? [],
      recipientCount,
      emailType: body.emailType ?? 'html',
      status: 'auto_draft',
      createdBy: userId,
    });
  }

  return { saved: true };
}

export async function deleteDraft(id: number, userId: string) {
  const [deleted] = await db
    .delete(emailBroadcasts)
    .where(
      and(
        eq(emailBroadcasts.id, id),
        eq(emailBroadcasts.createdBy, userId),
        inArray(emailBroadcasts.status, ['draft', 'auto_draft'])
      )
    )
    .returning({ id: emailBroadcasts.id });

  if (!deleted) throw new Error('Draft not found');
  return { deleted: true };
}

export async function getBroadcastDetails(id: number) {
  const [row] = await db.select().from(emailBroadcasts).where(eq(emailBroadcasts.id, id));
  if (!row) throw new Error('Broadcast not found');
  return row;
}

// ── Progress ──

export async function getBroadcastProgress(batchId: string) {
  const [broadcast] = await db
    .select()
    .from(emailBroadcasts)
    .where(eq(emailBroadcasts.batchId, batchId));

  if (!broadcast) throw new Error('Broadcast not found');

  const stats = await db
    .select({
      total: count(),
      sent: sql<number>`COUNT(*) FILTER (WHERE status = 'sent')`,
      failed: sql<number>`COUNT(*) FILTER (WHERE status = 'failed')`,
      pending: sql<number>`COUNT(*) FILTER (WHERE status = 'pending')`,
    })
    .from(emailBroadcastLogs)
    .where(eq(emailBroadcastLogs.broadcastId, broadcast.id));

  const { total, sent, failed, pending } = stats[0];
  const processed = Number(sent) + Number(failed);
  const progressPercent = Number(total) > 0
    ? Math.round((processed / Number(total)) * 100 * 100) / 100
    : 0;

  return {
    broadcastId: broadcast.id,
    batchId: broadcast.batchId,
    subject: broadcast.subject,
    status: broadcast.status,
    total: Number(total),
    sent: Number(sent),
    failed: Number(failed),
    pending: Number(pending),
    processed,
    progressPercent,
    startedAt: broadcast.startedAt,
    completedAt: broadcast.completedAt,
    updatedAt: broadcast.updatedAt,
    errorMessage: broadcast.errorMessage,
  };
}

// ── Cancel / Retry ──

export async function cancelBroadcast(id: number) {
  const [updated] = await db
    .update(emailBroadcasts)
    .set({ status: 'cancelled', updatedAt: new Date() })
    .where(eq(emailBroadcasts.id, id))
    .returning({ id: emailBroadcasts.id });

  if (!updated) throw new Error('Broadcast not found');
  return { cancelled: true };
}

export async function retryFailed(id: number) {
  const resetResult = await db
    .update(emailBroadcastLogs)
    .set({ status: 'pending', errorMessage: null, retryCount: sql`${emailBroadcastLogs.retryCount} + 1` })
    .where(and(eq(emailBroadcastLogs.broadcastId, id), eq(emailBroadcastLogs.status, 'failed')))
    .returning({ id: emailBroadcastLogs.id });

  if (resetResult.length === 0) return { retried: 0 };

  await db.update(emailBroadcasts)
    .set({ status: 'processing', updatedAt: new Date() })
    .where(eq(emailBroadcasts.id, id));

  const [broadcast] = await db.select().from(emailBroadcasts).where(eq(emailBroadcasts.id, id));
  processBroadcastAsync(broadcast.id, broadcast.batchId!);

  return { retried: resetResult.length };
}

// ── Stats ──

export async function getQuickStats() {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - today.getDay());

    const monthAgo = new Date();
    monthAgo.setDate(monthAgo.getDate() - 30);

    const [todayRow] = await db
      .select({ c: count() })
      .from(emailBroadcasts)
      .where(
        and(
          sql`${emailBroadcasts.createdAt} >= ${today}`,
          notInArray(emailBroadcasts.status, ['draft', 'auto_draft'])
        )
      );

    const [weekRow] = await db
      .select({ c: count() })
      .from(emailBroadcasts)
      .where(
        and(
          sql`${emailBroadcasts.createdAt} >= ${weekStart}`,
          notInArray(emailBroadcasts.status, ['draft', 'auto_draft'])
        )
      );

    const [successRow] = await db
      .select({
        total: count(),
        successful: sql<number>`COUNT(*) FILTER (WHERE status = 'completed')`,
      })
      .from(emailBroadcasts)
      .where(
        and(
          sql`${emailBroadcasts.createdAt} >= ${monthAgo}`,
          notInArray(emailBroadcasts.status, ['draft', 'auto_draft'])
        )
      );

    const successRate = Number(successRow.total) > 0
      ? Math.round((Number(successRow.successful) / Number(successRow.total)) * 100 * 10) / 10
      : 0;

    return {
      today: Number(todayRow.c),
      week: Number(weekRow.c),
      successRate,
    };
  } catch {
    return { today: 0, week: 0, successRate: 0 };
  }
}

// ── Start Broadcast ──

export async function startBroadcast(body: CreateBroadcastBody, userId: string) {
  if (!body.contentHtml && !body.contentPlain) {
    throw new Error('Email content is required');
  }

  const processedRecipients = await resolveRecipients(body.recipients);
  if (processedRecipients.length === 0) {
    throw new Error('No valid recipients found');
  }

  const batchId = generateBatchId();

  const [broadcast] = await db
    .insert(emailBroadcasts)
    .values({
      subject: body.subject,
      contentHtml: body.contentHtml ?? '',
      contentPlain: body.contentPlain ?? '',
      recipients: processedRecipients,
      recipientCount: processedRecipients.length,
      emailType: body.emailType,
      status: 'processing',
      batchId,
      createdBy: userId,
      startedAt: new Date(),
    })
    .returning({ id: emailBroadcasts.id });

  await db.insert(emailBroadcastLogs).values(
    processedRecipients.map(r => ({
      broadcastId: broadcast.id,
      batchId,
      recipientEmail: r.email,
      recipientName: r.name,
      status: 'pending' as const,
    }))
  );

  // kick off async (fire-and-forget)
  processBroadcastAsync(broadcast.id, batchId);

  return {
    broadcastId: broadcast.id,
    batchId,
    recipientCount: processedRecipients.length,
  };
}

// ── Test Send ──

export async function sendTestEmail(testEmail: string, subject: string, content: string, emailType: 'html' | 'plain') {
  if (emailType === 'plain') {
    return mailService.sendPlainEmail(testEmail, subject, content);
  }
  return mailService.sendEmail(testEmail, subject, content);
}

// ── Background processing ──

async function isCancelled(broadcastId: number): Promise<boolean> {
  const [row] = await db
    .select({ status: emailBroadcasts.status })
    .from(emailBroadcasts)
    .where(eq(emailBroadcasts.id, broadcastId));
  return row?.status === 'cancelled';
}

async function updateProgress(broadcastId: number, sentCount: number, failedCount: number) {
  await db.update(emailBroadcasts)
    .set({ sentCount, failedCount, updatedAt: new Date() })
    .where(eq(emailBroadcasts.id, broadcastId));
}

function processBroadcastAsync(broadcastId: number, batchId: string): void {
  // De-dupe: never run the same broadcast twice concurrently in this process
  // (the periodic worker and a live request could otherwise both kick it off).
  if (activeBroadcasts.has(broadcastId)) return;
  activeBroadcasts.add(broadcastId);
  (async () => {
    try {
      const [broadcast] = await db.select().from(emailBroadcasts).where(eq(emailBroadcasts.id, broadcastId));
      if (!broadcast) return;

      const pendingLogs = await db
        .select()
        .from(emailBroadcastLogs)
        .where(and(eq(emailBroadcastLogs.broadcastId, broadcastId), eq(emailBroadcastLogs.status, 'pending')))
        .orderBy(emailBroadcastLogs.id);

      let sentCount = broadcast.sentCount ?? 0;
      let failedCount = broadcast.failedCount ?? 0;

      const batches: typeof pendingLogs[] = [];
      for (let i = 0; i < pendingLogs.length; i += BATCH_SIZE) {
        batches.push(pendingLogs.slice(i, i + BATCH_SIZE));
      }

      for (let bi = 0; bi < batches.length; bi++) {
        if (await isCancelled(broadcastId)) return;

        for (const recipient of batches[bi]) {
          try {
            const htmlContent = personalizeContent(broadcast.contentHtml ?? '', recipient.recipientName ?? '');
            const plainContent = personalizeContent(broadcast.contentPlain ?? '', recipient.recipientName ?? '');

            let result: { success: boolean; message?: string };
            if (broadcast.emailType === 'plain') {
              result = await mailService.sendPlainEmail(recipient.recipientEmail!, broadcast.subject, plainContent || htmlContent.replace(/<[^>]+>/g, ''));
            } else {
              result = await mailService.sendEmail(recipient.recipientEmail!, broadcast.subject, htmlContent, plainContent || undefined);
            }

            if (result.success) {
              await db.update(emailBroadcastLogs)
                .set({ status: 'sent', sentAt: new Date() })
                .where(eq(emailBroadcastLogs.id, recipient.id));
              sentCount++;
            } else {
              await db.update(emailBroadcastLogs)
                .set({ status: 'failed', errorMessage: result.message ?? 'Send failed' })
                .where(eq(emailBroadcastLogs.id, recipient.id));
              failedCount++;
            }
          } catch (err) {
            await db.update(emailBroadcastLogs)
              .set({ status: 'failed', errorMessage: String((err as any)?.message ?? err) })
              .where(eq(emailBroadcastLogs.id, recipient.id));
            failedCount++;
          }

          await new Promise(r => setTimeout(r, EMAIL_DELAY_MS));
        }

        await updateProgress(broadcastId, sentCount, failedCount);

        if (bi < batches.length - 1) {
          await new Promise(r => setTimeout(r, BATCH_DELAY_MS));
        }
      }

      const finalStatus = sentCount === 0 && failedCount > 0 ? 'failed' : 'completed';
      await db.update(emailBroadcasts)
        .set({ status: finalStatus, sentCount, failedCount, completedAt: new Date(), updatedAt: new Date() })
        .where(eq(emailBroadcasts.id, broadcastId));

    } catch (err) {
      await db.update(emailBroadcasts)
        .set({ status: 'failed', errorMessage: String((err as any)?.message ?? err), updatedAt: new Date() })
        .where(eq(emailBroadcasts.id, broadcastId));
    } finally {
      activeBroadcasts.delete(broadcastId);
    }
  })();
}

// ── Background worker: recover broadcasts stranded by a crash/restart ──

/**
 * Finds broadcasts left in 'processing' (e.g. the server died mid-send) and
 * resumes them. Safe to call repeatedly: the in-process guard prevents
 * double-sending, and only broadcasts idle for >= STALE_BROADCAST_MS are
 * touched, so an actively-progressing job is never disturbed. Because
 * processBroadcastAsync only picks up logs still in 'pending' status, resuming
 * continues exactly where it left off — already-sent recipients are skipped.
 */
export async function resumeStuckBroadcasts(): Promise<number> {
  const stuck = await db
    .select({ id: emailBroadcasts.id, batchId: emailBroadcasts.batchId, updatedAt: emailBroadcasts.updatedAt })
    .from(emailBroadcasts)
    .where(eq(emailBroadcasts.status, 'processing'));

  const now = Date.now();
  let resumed = 0;
  for (const b of stuck) {
    if (activeBroadcasts.has(b.id)) continue; // already running in this process
    const updatedAt = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
    if (now - updatedAt < STALE_BROADCAST_MS) continue; // still actively progressing
    processBroadcastAsync(b.id, b.batchId ?? '');
    resumed++;
  }
  return resumed;
}

/**
 * Starts the background broadcast worker: recovers stranded jobs on boot, then
 * sweeps on an interval. Call once at server startup.
 */
export function startBroadcastWorker(intervalMs = 60_000): void {
  resumeStuckBroadcasts()
    .then((n) => { if (n > 0) console.log(`[broadcast-worker] resumed ${n} stranded broadcast(s) on startup`); })
    .catch((e) => console.error('[broadcast-worker] startup recovery failed:', e));

  setInterval(() => {
    resumeStuckBroadcasts().catch((e) => console.error('[broadcast-worker] sweep failed:', e));
  }, intervalMs);
}
