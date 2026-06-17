import { sendEmail, verifyConnection } from '../../../../services/mail.service';
import { renderCredentialsEmail } from './template';
import type { SendCredentialBody, StartBatchBody } from './model';
import { db } from '../../../../db';
import { emailCredentialBatches, emailCredentialSends } from '../../../../db/schema';
import { eq, desc } from 'drizzle-orm';

const VALID_DOMAINS = ['@kmitl.ac.th', '@it.kmitl.ac.th'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Email must be a well-formed address on an allowed KMITL domain. */
export function isValidCredentialEmail(email: string): boolean {
  const e = email.trim().toLowerCase();
  if (!EMAIL_RE.test(e)) return false;
  return VALID_DOMAINS.some((d) => e.endsWith(d));
}

/** Send one student their login credentials via the branded HTML template. */
export async function sendStudentCredentials(input: SendCredentialBody) {
  const fullName = `${input.firstname ?? ''} ${input.lastname ?? ''}`.trim();
  const html = renderCredentialsEmail({
    fullName,
    studentId: input.username,
    password: input.password,
  });
  return sendEmail(input.email, 'ข้อมูลการเข้าสู่ระบบ IT@KMITL', html);
}

/** Verify the SMTP transporter can connect/authenticate. */
export async function testEmailConnection() {
  return verifyConnection();
}

/** Start a background batch job for sending emails */
export async function startBatch(input: typeof StartBatchBody.static, createdBy: string) {
  // Create batch record
  const [batch] = await db.insert(emailCredentialBatches).values({
    batchName: input.batchName,
    createdBy,
    totalEmails: input.items.length,
    status: 'processing',
    startedAt: new Date(),
  }).returning();

  // Create send records
  const sendsToInsert = input.items.map(item => ({
    batchId: batch.id,
    recipientEmail: item.email,
    username: item.username,
    firstName: item.firstname ?? '',
    lastName: item.lastname ?? '',
    status: 'pending' as const,
  }));

  if (sendsToInsert.length > 0) {
    await db.insert(emailCredentialSends).values(sendsToInsert);
  }

  // Process asynchronously without awaiting
  setTimeout(() => processBatch(batch.id, input.items, input.delayMs ?? 1000, input.batchSize ?? 25, input.batchDelayMs ?? 2000), 0);

  return batch;
}

/** Process the batch asynchronously */
async function processBatch(batchId: number, items: SendCredentialBody[], delayMs: number, batchSize: number, batchDelayMs: number) {
  try {
    let successful = 0;
    let failed = 0;

    // Get send records ordered by ID to match the insertion order of items
    const sends = await db.select().from(emailCredentialSends)
      .where(eq(emailCredentialSends.batchId, batchId))
      .orderBy(emailCredentialSends.id);

    // Process in chunks based on batchSize
    for (let i = 0; i < items.length; i += batchSize) {
      const chunk = items.slice(i, i + batchSize);
      
      for (let j = 0; j < chunk.length; j++) {
        const itemIndex = i + j;
        const item = chunk[j];
        const sendRecord = sends[itemIndex];

        if (!isValidCredentialEmail(item.email)) {
          failed++;
          if (sendRecord) {
            await db.update(emailCredentialSends)
              .set({ status: 'failed', errorMessage: 'Invalid email domain', updatedAt: new Date() })
              .where(eq(emailCredentialSends.id, sendRecord.id));
          }
          continue;
        }

        try {
          const res = await sendStudentCredentials(item);
          if (res.success) {
            successful++;
            if (sendRecord) {
              await db.update(emailCredentialSends)
                .set({ status: 'sent', sentAt: new Date(), updatedAt: new Date() })
                .where(eq(emailCredentialSends.id, sendRecord.id));
            }
          } else {
            failed++;
            if (sendRecord) {
              await db.update(emailCredentialSends)
                .set({ status: 'failed', errorMessage: res.message ?? 'Failed to send', updatedAt: new Date() })
                .where(eq(emailCredentialSends.id, sendRecord.id));
            }
          }
        } catch (err: any) {
          failed++;
          if (sendRecord) {
            await db.update(emailCredentialSends)
              .set({ status: 'failed', errorMessage: err?.message ?? 'Unknown error', updatedAt: new Date() })
              .where(eq(emailCredentialSends.id, sendRecord.id));
          }
        }

        // Delay between individual emails within a batch chunk
        if (delayMs > 0 && j < chunk.length - 1) {
          await new Promise(resolve => setTimeout(resolve, delayMs));
        }
      }

      // Delay between batch chunks (unless it's the last chunk)
      if (batchDelayMs > 0 && i + batchSize < items.length) {
        await new Promise(resolve => setTimeout(resolve, batchDelayMs));
      }
    }

    // Complete batch
    await db.update(emailCredentialBatches)
      .set({
        status: 'completed',
        successfulEmails: successful,
        failedEmails: failed,
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(emailCredentialBatches.id, batchId));

  } catch (globalErr: any) {
    console.error(`[processBatch] Fatal error in batch ${batchId}:`, globalErr);
    await db.update(emailCredentialBatches)
      .set({
        status: 'failed',
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(emailCredentialBatches.id, batchId));
  }
}

/** Get recent batches */
export async function getRecentBatches(limit: number = 10) {
  return db.select()
    .from(emailCredentialBatches)
    .orderBy(desc(emailCredentialBatches.createdAt))
    .limit(limit);
}

/** Get specific batch with its send records */
export async function getBatchDetails(batchId: number) {
  const [batch] = await db.select().from(emailCredentialBatches).where(eq(emailCredentialBatches.id, batchId)); 
  if (!batch) return null;

  const sends = await db.select().from(emailCredentialSends).where(eq(emailCredentialSends.batchId, batchId));  

  // Calculate real-time stats if the batch is still processing
  if (batch.status === 'processing' || batch.status === 'pending') {
    batch.successfulEmails = sends.filter(s => s.status === 'sent').length;
    batch.failedEmails = sends.filter(s => s.status === 'failed').length;
  }

  return { batch, sends };
}
