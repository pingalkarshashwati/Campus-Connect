import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db/index.js';
import { authenticate, signToken } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { asyncHandler, pickAvatarColor } from '../utils/helpers.js';
import { badRequest, conflict, unauthorized } from '../utils/errors.js';
import { createNotification, logActivity } from '../services/notifications.js';

const router = Router();

const registerSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(100),
  fullName: z.string().trim().min(2, 'Full name is required.').max(100),
  department: z.string().trim().min(2).max(100).optional().default('General Studies'),
  graduationYear: z.coerce.number().int().min(2020).max(2035).nullable().optional(),
  bio: z.string().trim().max(500).optional().default(''),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  department: z.string().trim().min(2).max(100).optional(),
  graduationYear: z.coerce.number().int().min(2020).max(2035).nullable().optional(),
  bio: z.string().trim().max(500).optional(),
  avatarColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Avatar color must be a valid hex color.')
    .optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters long.').max(100),
});

function serializeUser(row: {
  id: string;
  email: string;
  full_name: string;
  role: string;
  department: string;
  graduation_year: number | null;
  bio: string;
  avatar_color: string;
  is_active: boolean;
  created_at?: string;
}) {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    department: row.department,
    graduationYear: row.graduation_year,
    bio: row.bio,
    avatarColor: row.avatar_color,
    isActive: row.is_active,
    ...(row.created_at ? { createdAt: row.created_at } : {}),
  };
}

// POST /api/auth/register — always creates a student account (privilege escalation prevented)
router.post(
  '/register',
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const email = req.body.email.toLowerCase();
    const existing = await query('SELECT id FROM users WHERE LOWER(email) = $1', [email]);
    if (existing.rows.length > 0) {
      throw conflict('An account with this email already exists.');
    }

    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(req.body.password, 10);
    const avatarColor = pickAvatarColor(email);

    const inserted = await query<{
      id: string;
      email: string;
      full_name: string;
      role: 'student';
      department: string;
      graduation_year: number | null;
      bio: string;
      avatar_color: string;
      is_active: boolean;
      created_at: string;
    }>(
      `INSERT INTO users (id, email, password_hash, full_name, role, department, graduation_year, bio, avatar_color)
       VALUES ($1, $2, $3, $4, 'student', $5, $6, $7, $8)
       RETURNING id, email, full_name, role, department, graduation_year, bio, avatar_color, is_active, created_at`,
      [
        id,
        email,
        passwordHash,
        req.body.fullName,
        req.body.department,
        req.body.graduationYear ?? null,
        req.body.bio,
        avatarColor,
      ]
    );

    const userRow = inserted.rows[0];
    const token = signToken({ id: userRow.id, role: userRow.role });

    await createNotification({
      userId: userRow.id,
      title: 'Welcome to CampusConnect!',
      message: 'Explore campus clubs, RSVP to upcoming events, and stay up to date with announcements.',
      type: 'system',
      linkUrl: '/clubs',
    });

    await logActivity({
      actorId: userRow.id,
      action: 'user.registered',
      entityType: 'user',
      entityId: userRow.id,
      summary: `${userRow.full_name} created a student account`,
    });

    res.status(201).json({
      token,
      user: serializeUser(userRow),
    });
  })
);

// POST /api/auth/login
router.post(
  '/login',
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const email = req.body.email.toLowerCase();
    const result = await query<{
      id: string;
      email: string;
      password_hash: string;
      full_name: string;
      role: 'student' | 'club_admin' | 'super_admin';
      department: string;
      graduation_year: number | null;
      bio: string;
      avatar_color: string;
      is_active: boolean;
      created_at: string;
    }>(
      `SELECT id, email, password_hash, full_name, role, department, graduation_year, bio, avatar_color, is_active, created_at
       FROM users WHERE LOWER(email) = $1`,
      [email]
    );

    const userRow = result.rows[0];
    if (!userRow) {
      throw unauthorized('Invalid email or password.');
    }

    const match = await bcrypt.compare(req.body.password, userRow.password_hash);
    if (!match) {
      throw unauthorized('Invalid email or password.');
    }

    if (!userRow.is_active) {
      throw unauthorized('This account has been suspended. Contact a campus administrator.');
    }

    const token = signToken({ id: userRow.id, role: userRow.role });
    res.json({
      token,
      user: serializeUser(userRow),
    });
  })
);

// GET /api/auth/me
router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const unreadRes = await query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM notifications WHERE user_id = $1 AND is_read = FALSE',
      [req.user!.id]
    );
    res.json({
      user: req.user,
      unreadNotifications: Number(unreadRes.rows[0]?.count || 0),
    });
  })
);

// PATCH /api/auth/me
router.patch(
  '/me',
  authenticate,
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const current = req.user!;
    const updated = await query<{
      id: string;
      email: string;
      full_name: string;
      role: string;
      department: string;
      graduation_year: number | null;
      bio: string;
      avatar_color: string;
      is_active: boolean;
    }>(
      `UPDATE users
       SET full_name = $1,
           department = $2,
           graduation_year = $3,
           bio = $4,
           avatar_color = $5,
           updated_at = NOW()
       WHERE id = $6
       RETURNING id, email, full_name, role, department, graduation_year, bio, avatar_color, is_active`,
      [
        req.body.fullName ?? current.fullName,
        req.body.department ?? current.department,
        req.body.graduationYear !== undefined ? req.body.graduationYear : current.graduationYear,
        req.body.bio ?? current.bio,
        req.body.avatarColor ?? current.avatarColor,
        current.id,
      ]
    );

    res.json({ user: serializeUser(updated.rows[0]) });
  })
);

// POST /api/auth/change-password
router.post(
  '/change-password',
  authenticate,
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const userRes = await query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = $1',
      [req.user!.id]
    );
    const match = await bcrypt.compare(req.body.currentPassword, userRes.rows[0].password_hash);
    if (!match) {
      throw badRequest('Current password is incorrect.');
    }

    const newHash = await bcrypt.hash(req.body.newPassword, 10);
    await query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
      newHash,
      req.user!.id,
    ]);

    res.json({ message: 'Password updated successfully.' });
  })
);

export default router;
