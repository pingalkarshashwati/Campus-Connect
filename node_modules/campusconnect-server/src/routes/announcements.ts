import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/index.js';
import { authenticate, canManageClub, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { asyncHandler, isValidUuid } from '../utils/helpers.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { broadcastNotification, logActivity } from '../services/notifications.js';

const router = Router();

const createAnnouncementSchema = z.object({
  title: z.string().trim().min(3).max(160),
  content: z.string().trim().min(10).max(3000),
  priority: z.enum(['normal', 'important', 'urgent']).default('normal'),
  scope: z.enum(['campus', 'club']).default('campus'),
  clubId: z.string().uuid().nullable().optional(),
  isPinned: z.boolean().optional().default(false),
});

const updateAnnouncementSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  content: z.string().trim().min(10).max(3000).optional(),
  priority: z.enum(['normal', 'important', 'urgent']).optional(),
  isPinned: z.boolean().optional(),
});

// GET /api/announcements
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const scope = typeof req.query.scope === 'string' ? req.query.scope : 'all';
    const priority = typeof req.query.priority === 'string' ? req.query.priority : 'all';
    const clubId = typeof req.query.clubId === 'string' ? req.query.clubId : '';

    const params: unknown[] = [];
    const conditions: string[] = [];

    if (user.role !== 'super_admin') {
      params.push(user.id);
      const u = `$${params.length}`;
      conditions.push(`(
        a.scope = 'campus'
        OR c.admin_id = ${u}
        OR EXISTS (SELECT 1 FROM club_memberships cm WHERE cm.club_id = a.club_id AND cm.user_id = ${u} AND cm.status = 'approved')
      )`);
    }

    if (scope === 'campus' || scope === 'club') {
      params.push(scope);
      conditions.push(`a.scope = $${params.length}`);
    }

    if (['normal', 'important', 'urgent'].includes(priority)) {
      params.push(priority);
      conditions.push(`a.priority = $${params.length}`);
    }

    if (clubId && isValidUuid(clubId)) {
      params.push(clubId);
      conditions.push(`a.club_id = $${params.length}`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await query(
      `SELECT
        a.id,
        a.title,
        a.content,
        a.priority,
        a.scope,
        a.club_id AS "clubId",
        c.name AS "clubName",
        c.logo_color AS "clubColor",
        a.author_id AS "authorId",
        u.full_name AS "authorName",
        u.role AS "authorRole",
        a.is_pinned AS "isPinned",
        a.created_at AS "createdAt",
        a.updated_at AS "updatedAt"
      FROM announcements a
      LEFT JOIN clubs c ON c.id = a.club_id
      LEFT JOIN users u ON u.id = a.author_id
      ${whereClause}
      ORDER BY a.is_pinned DESC, a.created_at DESC`,
      params
    );

    res.json({ announcements: result.rows });
  })
);

// POST /api/announcements
router.post(
  '/',
  authenticate,
  requireRole('club_admin', 'super_admin'),
  validateBody(createAnnouncementSchema),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const { title, content, priority, scope, clubId, isPinned } = req.body;

    if (scope === 'campus') {
      if (user.role !== 'super_admin') {
        throw forbidden('Only super administrators can publish campus-wide announcements.');
      }
    } else {
      if (!clubId) {
        throw badRequest('Club ID is required for club-scoped announcements.');
      }
      const allowed = await canManageClub(user, clubId);
      if (!allowed) {
        throw forbidden('You do not manage the selected club.');
      }
    }

    const id = crypto.randomUUID();
    const resolvedClubId = scope === 'campus' ? null : clubId;

    const inserted = await query(
      `INSERT INTO announcements (id, title, content, priority, scope, club_id, author_id, is_pinned)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING id, title, content, priority, scope, club_id AS "clubId", author_id AS "authorId",
                 is_pinned AS "isPinned", created_at AS "createdAt"`,
      [id, title, content, priority, scope, resolvedClubId, user.id, Boolean(isPinned)]
    );

    // Fan out notifications to target audience
    let recipientIds: string[] = [];
    if (scope === 'campus') {
      const usersRes = await query<{ id: string }>(
        'SELECT id FROM users WHERE is_active = TRUE AND id != $1',
        [user.id]
      );
      recipientIds = usersRes.rows.map((u) => u.id);
    } else if (resolvedClubId) {
      const membersRes = await query<{ user_id: string }>(
        "SELECT user_id FROM club_memberships WHERE club_id = $1 AND status = 'approved' AND user_id != $2",
        [resolvedClubId, user.id]
      );
      recipientIds = membersRes.rows.map((m) => m.user_id);
    }

    await broadcastNotification({
      userIds: recipientIds,
      title: `${priority === 'urgent' ? 'Urgent: ' : ''}${title}`,
      message: content.slice(0, 140) + (content.length > 140 ? '…' : ''),
      type: 'announcement',
      linkUrl: '/announcements',
    });

    await logActivity({
      actorId: user.id,
      action: 'announcement.created',
      entityType: 'announcement',
      entityId: id,
      summary: `${user.fullName} posted ${scope} announcement "${title}"`,
    });

    res.status(201).json({ announcement: inserted.rows[0] });
  })
);

// PATCH /api/announcements/:id
router.patch(
  '/:id',
  authenticate,
  validateBody(updateAnnouncementSchema),
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidUuid(id)) throw badRequest('Invalid announcement ID.');

    const existingRes = await query<{
      id: string;
      scope: string;
      club_id: string | null;
      title: string;
      content: string;
      priority: string;
      is_pinned: boolean;
    }>('SELECT * FROM announcements WHERE id = $1', [id]);
    const existing = existingRes.rows[0];
    if (!existing) throw notFound('Announcement not found.');

    const user = req.user!;
    if (existing.scope === 'campus' && user.role !== 'super_admin') {
      throw forbidden('Only super admins can edit campus-wide announcements.');
    }
    if (existing.scope === 'club' && existing.club_id) {
      const allowed = await canManageClub(user, existing.club_id);
      if (!allowed) throw forbidden('You do not have permission to edit this announcement.');
    }

    const updated = await query(
      `UPDATE announcements
       SET title = $1, content = $2, priority = $3, is_pinned = $4, updated_at = NOW()
       WHERE id = $5
       RETURNING id, title, content, priority, scope, club_id AS "clubId", is_pinned AS "isPinned", updated_at AS "updatedAt"`,
      [
        req.body.title ?? existing.title,
        req.body.content ?? existing.content,
        req.body.priority ?? existing.priority,
        req.body.isPinned ?? existing.is_pinned,
        id,
      ]
    );

    res.json({ announcement: updated.rows[0] });
  })
);

// DELETE /api/announcements/:id
router.delete(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidUuid(id)) throw badRequest('Invalid announcement ID.');

    const existingRes = await query<{ scope: string; club_id: string | null; title: string }>(
      'SELECT scope, club_id, title FROM announcements WHERE id = $1',
      [id]
    );
    const existing = existingRes.rows[0];
    if (!existing) throw notFound('Announcement not found.');

    if (existing.scope === 'campus' && req.user!.role !== 'super_admin') {
      throw forbidden('Only super admins can delete campus-wide announcements.');
    }
    if (existing.scope === 'club' && existing.club_id) {
      const allowed = await canManageClub(req.user!, existing.club_id);
      if (!allowed) throw forbidden('You do not have permission to delete this announcement.');
    }

    await query('DELETE FROM announcements WHERE id = $1', [id]);
    res.json({ message: 'Announcement deleted.' });
  })
);

export default router;
