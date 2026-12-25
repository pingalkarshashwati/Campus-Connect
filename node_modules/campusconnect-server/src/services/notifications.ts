import crypto from 'node:crypto';
import { query } from '../db/index.js';

export type NotificationType = 'announcement' | 'event' | 'club' | 'registration' | 'system';

export async function createNotification(input: {
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  linkUrl?: string | null;
}): Promise<void> {
  await query(
    `INSERT INTO notifications (id, user_id, title, message, type, link_url)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [crypto.randomUUID(), input.userId, input.title, input.message, input.type, input.linkUrl ?? null]
  );
}

export async function broadcastNotification(input: {
  userIds: string[];
  title: string;
  message: string;
  type: NotificationType;
  linkUrl?: string | null;
}): Promise<void> {
  const uniqueIds = Array.from(new Set(input.userIds));
  if (uniqueIds.length === 0) return;

  for (const userId of uniqueIds) {
    await query(
      `INSERT INTO notifications (id, user_id, title, message, type, link_url)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [crypto.randomUUID(), userId, input.title, input.message, input.type, input.linkUrl ?? null]
    );
  }
}

export async function logActivity(input: {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
}): Promise<void> {
  await query(
    `INSERT INTO activity_logs (id, actor_id, action, entity_type, entity_id, summary)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      crypto.randomUUID(),
      input.actorId,
      input.action,
      input.entityType,
      input.entityId ?? null,
      input.summary,
    ]
  );
}
