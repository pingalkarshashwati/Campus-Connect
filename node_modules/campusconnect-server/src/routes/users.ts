import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db/index.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { asyncHandler, isValidUuid, pickAvatarColor } from '../utils/helpers.js';
import { badRequest, conflict, notFound } from '../utils/errors.js';
import { logActivity } from '../services/notifications.js';

const router = Router();

const createUserSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(100),
  fullName: z.string().trim().min(2).max(100),
  role: z.enum(['student', 'club_admin', 'super_admin']),
  department: z.string().trim().min(2).max(100).default('General Studies'),
  graduationYear: z.coerce.number().int().min(2020).max(2035).nullable().optional(),
});

const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  role: z.enum(['student', 'club_admin', 'super_admin']).optional(),
  department: z.string().trim().min(2).max(100).optional(),
  graduationYear: z.coerce.number().int().min(2020).max(2035).nullable().optional(),
  isActive: z.boolean().optional(),
});

// All routes require super_admin
router.use(authenticate, requireRole('super_admin'));

// GET /api/users
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const role = typeof req.query.role === 'string' ? req.query.role : 'all';
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';

    const params: unknown[] = [];
    const conditions: string[] = [];

    if (search) {
      params.push(`%${search}%`);
      const p = `$${params.length}`;
      conditions.push(`(u.full_name ILIKE ${p} OR u.email ILIKE ${p} OR u.department ILIKE ${p})`);
    }
    if (['student', 'club_admin', 'super_admin'].includes(role)) {
      params.push(role);
      conditions.push(`u.role = $${params.length}`);
    }
    if (status === 'active') {
      conditions.push('u.is_active = TRUE');
    } else if (status === 'suspended') {
      conditions.push('u.is_active = FALSE');
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await query(
      `SELECT
        u.id,
        u.email,
        u.full_name AS "fullName",
        u.role,
        u.department,
        u.graduation_year AS "graduationYear",
        u.avatar_color AS "avatarColor",
        u.is_active AS "isActive",
        u.created_at AS "createdAt",
        (SELECT COUNT(*)::int FROM club_memberships cm WHERE cm.user_id = u.id AND cm.status = 'approved') AS "clubCount",
        (SELECT COUNT(*)::int FROM event_registrations er WHERE er.user_id = u.id AND er.status IN ('registered', 'attended')) AS "eventCount"
      FROM users u
      ${whereClause}
      ORDER BY u.created_at DESC`,
      params
    );

    res.json({ users: result.rows });
  })
);

// POST /api/users
router.post(
  '/',
  validateBody(createUserSchema),
  asyncHandler(async (req, res) => {
    const email = req.body.email.toLowerCase();
    const existing = await query('SELECT id FROM users WHERE LOWER(email) = $1', [email]);
    if (existing.rows.length > 0) {
      throw conflict('A user with this email already exists.');
    }

    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(req.body.password, 10);
    const inserted = await query(
      `INSERT INTO users (id, email, password_hash, full_name, role, department, graduation_year, avatar_color)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING id, email, full_name AS "fullName", role, department, graduation_year AS "graduationYear",
                 avatar_color AS "avatarColor", is_active AS "isActive", created_at AS "createdAt"`,
      [
        id,
        email,
        passwordHash,
        req.body.fullName,
        req.body.role,
        req.body.department,
        req.body.graduationYear ?? null,
        pickAvatarColor(email),
      ]
    );

    await logActivity({
      actorId: req.user!.id,
      action: 'user.created',
      entityType: 'user',
      entityId: id,
      summary: `${req.user!.fullName} created ${req.body.role} account for ${req.body.fullName}`,
    });

    res.status(201).json({ user: inserted.rows[0] });
  })
);

// PATCH /api/users/:id
router.patch(
  '/:id',
  validateBody(updateUserSchema),
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidUuid(id)) throw badRequest('Invalid user ID.');

    if (id === req.user!.id && req.body.isActive === false) {
      throw badRequest('You cannot suspend your own super administrator account.');
    }
    if (id === req.user!.id && req.body.role && req.body.role !== 'super_admin') {
      throw badRequest('You cannot demote your own super administrator account.');
    }

    const existingRes = await query<{
      full_name: string;
      role: string;
      department: string;
      graduation_year: number | null;
      is_active: boolean;
    }>('SELECT full_name, role, department, graduation_year, is_active FROM users WHERE id = $1', [id]);
    const existing = existingRes.rows[0];
    if (!existing) throw notFound('User not found.');

    const updated = await query(
      `UPDATE users
       SET full_name = $1, role = $2, department = $3, graduation_year = $4, is_active = $5, updated_at = NOW()
       WHERE id = $6
       RETURNING id, email, full_name AS "fullName", role, department, graduation_year AS "graduationYear",
                 avatar_color AS "avatarColor", is_active AS "isActive", created_at AS "createdAt"`,
      [
        req.body.fullName ?? existing.full_name,
        req.body.role ?? existing.role,
        req.body.department ?? existing.department,
        req.body.graduationYear !== undefined ? req.body.graduationYear : existing.graduation_year,
        req.body.isActive ?? existing.is_active,
        id,
      ]
    );

    await logActivity({
      actorId: req.user!.id,
      action: 'user.updated',
      entityType: 'user',
      entityId: id,
      summary: `${req.user!.fullName} updated account for ${existing.full_name}`,
    });

    res.json({ user: updated.rows[0] });
  })
);

export default router;
