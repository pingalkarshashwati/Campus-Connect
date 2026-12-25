import { Router } from 'express';
import { query } from '../db/index.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler, isValidUuid } from '../utils/helpers.js';
import { badRequest, notFound } from '../utils/errors.js';

const router = Router();

// GET /api/notifications
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const unreadOnly = req.query.unreadOnly === 'true';
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));

    const rowsRes = await query(
      `SELECT
        id,
        title,
        message,
        type,
        link_url AS "linkUrl",
        is_read AS "isRead",
        created_at AS "createdAt"
      FROM notifications
      WHERE user_id = $1 ${unreadOnly ? 'AND is_read = FALSE' : ''}
      ORDER BY created_at DESC
      LIMIT $2`,
      [req.user!.id, limit]
    );

    const unreadRes = await query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM notifications WHERE user_id = $1 AND is_read = FALSE',
      [req.user!.id]
    );

    res.json({
      notifications: rowsRes.rows,
      unreadCount: Number(unreadRes.rows[0]?.count || 0),
    });
  })
);

// PATCH /api/notifications/read-all
router.patch(
  '/read-all',
  authenticate,
  asyncHandler(async (req, res) => {
    await query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE', [
      req.user!.id,
    ]);
    res.json({ message: 'All notifications marked as read.', unreadCount: 0 });
  })
);

// PATCH /api/notifications/:id/read
router.patch(
  '/:id/read',
  authenticate,
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidUuid(id)) throw badRequest('Invalid notification ID.');

    const updated = await query(
      `UPDATE notifications
       SET is_read = TRUE
       WHERE id = $1 AND user_id = $2
       RETURNING id, is_read AS "isRead"`,
      [id, req.user!.id]
    );
    if (!updated.rows[0]) throw notFound('Notification not found.');

    const unreadRes = await query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM notifications WHERE user_id = $1 AND is_read = FALSE',
      [req.user!.id]
    );
    res.json({
      notification: updated.rows[0],
      unreadCount: Number(unreadRes.rows[0]?.count || 0),
    });
  })
);

// DELETE /api/notifications/:id
router.delete(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidUuid(id)) throw badRequest('Invalid notification ID.');
    const del = await query(
      'DELETE FROM notifications WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, req.user!.id]
    );
    if (!del.rows[0]) throw notFound('Notification not found.');
    res.json({ message: 'Notification deleted.' });
  })
);

export default router;
