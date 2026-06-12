import { db } from '../db';
import { userLogs } from '../db/schema';

export async function insertLog(
    userId: string,
    action: string,
    details: Record<string, unknown>
): Promise<void> {
    try {
        await db.insert(userLogs).values({ userId, action, details });
    } catch {
        // fire-and-forget: logging must never break the main operation
    }
}
