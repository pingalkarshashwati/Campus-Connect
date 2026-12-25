import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/index.js';
import {
  authenticate,
  optionalAuthenticate,
  requireRole,
  canManageClub,
} from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { asyncHandler, isValidUuid, slugify, pickAvatarColor } from '../utils/helpers.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { createNotification, logActivity } from '../services/notifications.js';

const router = Router();

const createClubSchema = z.object({
  name: z.string().trim().min(3).max(80),
  description: z.string().trim().min(10).max(1500),
  category: z.string().trim().min(2).max(50),
  location: z.string().trim().min(2).max(120).default('Student Union'),
  meetingSchedule: z.string().trim().min(2).max(120).default('Weekly'),
  contactEmail: z.string().trim().email().or(z.literal('')).default(''),
  logoColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  requiresApproval: z.boolean().default(false),
  adminId: z.string().uuid().nullable().optional(),
  status: z.enum(['active', 'pending', 'archived']).optional(),
});

const updateClubSchema = createClubSchema.partial();

const memberActionSchema = z.object({
  status: z.enum(['approved', 'rejected']).optional(),
  role: z.enum(['member', 'officer']).optional(),
});

// GET /api/clubs
router.get(
  '/',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const mine = req.query.mine === 'true';
    const managed = req.query.managed === 'true';

    const params: unknown[] = [];
    const conditions: string[] = [];

    const userId = req.user?.id || null;
    const isSuper = req.user?.role === 'super_admin';

    if (search) {
      params.push(`%${search}%`);
      const p = `$${params.length}`;
      conditions.push(`(c.name ILIKE ${p} OR c.description ILIKE ${p} OR c.category ILIKE ${p})`);
    }

    if (category && category !== 'all') {
      params.push(category);
      conditions.push(`c.category = $${params.length}`);
    }

    if (status && status !== 'all') {
      params.push(status);
      conditions.push(`c.status = $${params.length}`);
    } else if (!isSuper && !managed) {
      // Public/student listing only shows active clubs by default, plus clubs the user manages
      if (userId) {
        params.push(userId);
        conditions.push(`(c.status = 'active' OR c.admin_id = $${params.length})`);
      } else {
        conditions.push(`c.status = 'active'`);
      }
    }

    if (mine && userId) {
      params.push(userId);
      conditions.push(
        `EXISTS (SELECT 1 FROM club_memberships m WHERE m.club_id = c.id AND m.user_id = $${params.length} AND m.status IN ('approved', 'pending'))`
      );
    }

    if (managed && userId) {
      if (!isSuper) {
        params.push(userId);
        const p = `$${params.length}`;
        conditions.push(
          `(c.admin_id = ${p} OR EXISTS (SELECT 1 FROM club_memberships m WHERE m.club_id = c.id AND m.user_id = ${p} AND m.role = 'officer' AND m.status = 'approved'))`
        );
      }
    }

    let userSelect = `NULL::text AS my_membership_status, NULL::text AS my_membership_role`;
    if (userId) {
      params.push(userId);
      const uParam = `$${params.length}`;
      userSelect = `
        (SELECT cm.status FROM club_memberships cm WHERE cm.club_id = c.id AND cm.user_id = ${uParam} LIMIT 1) AS my_membership_status,
        (SELECT cm.role FROM club_memberships cm WHERE cm.club_id = c.id AND cm.user_id = ${uParam} LIMIT 1) AS my_membership_role
      `;
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const sql = `
      SELECT
        c.id,
        c.name,
        c.slug,
        c.description,
        c.category,
        c.location,
        c.meeting_schedule AS "meetingSchedule",
        c.contact_email AS "contactEmail",
        c.logo_color AS "logoColor",
        c.requires_approval AS "requiresApproval",
        c.status,
        c.admin_id AS "adminId",
        u.full_name AS "adminName",
        u.email AS "adminEmail",
        c.created_at AS "createdAt",
        (SELECT COUNT(*)::int FROM club_memberships cm WHERE cm.club_id = c.id AND cm.status = 'approved') AS "memberCount",
        (SELECT COUNT(*)::int FROM club_memberships cm WHERE cm.club_id = c.id AND cm.status = 'pending') AS "pendingCount",
        (SELECT COUNT(*)::int FROM events e WHERE e.club_id = c.id AND e.status = 'published' AND e.end_time >= NOW()) AS "upcomingEventsCount",
        ${userSelect}
      FROM clubs c
      LEFT JOIN users u ON u.id = c.admin_id
      ${whereClause}
      ORDER BY CASE WHEN c.status = 'active' THEN 0 WHEN c.status = 'pending' THEN 1 ELSE 2 END, c.name ASC
    `;

    const result = await query(sql, params);

    const categoriesRes = await query<{ category: string }>(
      'SELECT DISTINCT category FROM clubs ORDER BY category ASC'
    );

    res.json({
      clubs: result.rows.map((r) => ({
        ...r,
        myMembershipStatus: r.my_membership_status ?? null,
        myMembershipRole: r.my_membership_role ?? null,
        my_membership_status: undefined,
        my_membership_role: undefined,
      })),
      categories: categoriesRes.rows.map((c) => c.category),
    });
  })
);

// GET /api/clubs/:id
router.get(
  '/:id',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidUuid(id)) {
      throw badRequest('Invalid club ID.');
    }

    const clubRes = await query<{
      id: string;
      name: string;
      slug: string;
      description: string;
      category: string;
      location: string;
      meetingSchedule: string;
      contactEmail: string;
      logoColor: string;
      requiresApproval: boolean;
      status: string;
      adminId: string | null;
      adminName: string | null;
      adminEmail: string | null;
      createdAt: string;
      memberCount: number;
      pendingCount: number;
    }>(
      `SELECT
        c.id,
        c.name,
        c.slug,
        c.description,
        c.category,
        c.location,
        c.meeting_schedule AS "meetingSchedule",
        c.contact_email AS "contactEmail",
        c.logo_color AS "logoColor",
        c.requires_approval AS "requiresApproval",
        c.status,
        c.admin_id AS "adminId",
        u.full_name AS "adminName",
        u.email AS "adminEmail",
        c.created_at AS "createdAt",
        (SELECT COUNT(*)::int FROM club_memberships cm WHERE cm.club_id = c.id AND cm.status = 'approved') AS "memberCount",
        (SELECT COUNT(*)::int FROM club_memberships cm WHERE cm.club_id = c.id AND cm.status = 'pending') AS "pendingCount"
      FROM clubs c
      LEFT JOIN users u ON u.id = c.admin_id
      WHERE c.id = $1`,
      [id]
    );

    const club = clubRes.rows[0];
    if (!club) throw notFound('Club not found.');

    const canManage = req.user ? await canManageClub(req.user, id) : false;

    let myMembership: { id: string; role: string; status: string } | null = null;
    if (req.user) {
      const mRes = await query<{ id: string; role: string; status: string }>(
        'SELECT id, role, status FROM club_memberships WHERE club_id = $1 AND user_id = $2',
        [id, req.user.id]
      );
      myMembership = mRes.rows[0] || null;
    }

    const membersRes = await query(
      `SELECT
        cm.id,
        cm.user_id AS "userId",
        u.full_name AS "fullName",
        u.email,
        u.department,
        u.graduation_year AS "graduationYear",
        u.avatar_color AS "avatarColor",
        cm.role,
        cm.status,
        cm.joined_at AS "joinedAt"
      FROM club_memberships cm
      JOIN users u ON u.id = cm.user_id
      WHERE cm.club_id = $1 ${canManage ? '' : "AND cm.status = 'approved'"}
      ORDER BY
        CASE cm.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
        CASE cm.role WHEN 'officer' THEN 0 ELSE 1 END,
        u.full_name ASC`,
      [id]
    );

    const eventsRes = await query(
      `SELECT
        e.id,
        e.title,
        e.description,
        e.category,
        e.location,
        e.start_time AS "startTime",
        e.end_time AS "endTime",
        e.capacity,
        e.status,
        e.is_featured AS "isFeatured",
        (SELECT COUNT(*)::int FROM event_registrations er WHERE er.event_id = e.id AND er.status IN ('registered', 'attended')) AS "registeredCount"
      FROM events e
      WHERE e.club_id = $1 ${canManage ? '' : "AND e.status IN ('published', 'completed')"}
      ORDER BY e.start_time DESC`,
      [id]
    );

    const annRes = await query(
      `SELECT
        a.id,
        a.title,
        a.content,
        a.priority,
        a.is_pinned AS "isPinned",
        a.created_at AS "createdAt",
        u.full_name AS "authorName"
      FROM announcements a
      LEFT JOIN users u ON u.id = a.author_id
      WHERE a.club_id = $1
      ORDER BY a.is_pinned DESC, a.created_at DESC`,
      [id]
    );

    res.json({
      club: {
        ...club,
        canManage,
        myMembership,
      },
      members: membersRes.rows,
      events: eventsRes.rows,
      announcements: annRes.rows,
    });
  })
);

// POST /api/clubs
router.post(
  '/',
  authenticate,
  requireRole('club_admin', 'super_admin'),
  validateBody(createClubSchema),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const name = req.body.name;
    const baseSlug = slugify(name);
    const existing = await query('SELECT id FROM clubs WHERE LOWER(name) = LOWER($1) OR slug = $2', [
      name,
      baseSlug,
    ]);
    if (existing.rows.length > 0) {
      throw conflict('A club with that name already exists.');
    }

    const isSuper = user.role === 'super_admin';
    const adminId = isSuper ? req.body.adminId ?? user.id : user.id;
    // Clubs created by club_admin start as pending approval; super_admin can activate immediately
    const status = isSuper ? req.body.status || 'active' : 'pending';
    const id = crypto.randomUUID();
    const logoColor = req.body.logoColor || pickAvatarColor(name);

    const inserted = await query(
      `INSERT INTO clubs (id, name, slug, description, category, location, meeting_schedule, contact_email, logo_color, requires_approval, status, admin_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       RETURNING id, name, slug, description, category, location, meeting_schedule AS "meetingSchedule",
                 contact_email AS "contactEmail", logo_color AS "logoColor", requires_approval AS "requiresApproval",
                 status, admin_id AS "adminId", created_at AS "createdAt"`,
      [
        id,
        name,
        baseSlug,
        req.body.description,
        req.body.category,
        req.body.location,
        req.body.meetingSchedule,
        req.body.contactEmail || user.email,
        logoColor,
        req.body.requiresApproval,
        status,
        adminId,
      ]
    );

    if (adminId) {
      await query(
        `INSERT INTO club_memberships (id, club_id, user_id, role, status)
         VALUES ($1, $2, $3, 'officer', 'approved')
         ON CONFLICT (club_id, user_id) DO NOTHING`,
        [crypto.randomUUID(), id, adminId]
      );
    }

    if (status === 'pending') {
      const supers = await query<{ id: string }>(
        "SELECT id FROM users WHERE role = 'super_admin' AND is_active = TRUE"
      );
      for (const s of supers.rows) {
        await createNotification({
          userId: s.id,
          title: 'New Club Pending Approval',
          message: `${user.fullName} submitted "${name}" for campus review.`,
          type: 'club',
          linkUrl: '/admin/clubs',
        });
      }
    }

    await logActivity({
      actorId: user.id,
      action: 'club.created',
      entityType: 'club',
      entityId: id,
      summary: `${user.fullName} created club "${name}" (${status})`,
    });

    res.status(201).json({ club: inserted.rows[0] });
  })
);

// PATCH /api/clubs/:id
router.patch(
  '/:id',
  authenticate,
  validateBody(updateClubSchema),
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidUuid(id)) throw badRequest('Invalid club ID.');

    const existingRes = await query<{
      id: string;
      name: string;
      description: string;
      category: string;
      location: string;
      meeting_schedule: string;
      contact_email: string;
      logo_color: string;
      requires_approval: boolean;
      status: string;
      admin_id: string | null;
    }>('SELECT * FROM clubs WHERE id = $1', [id]);
    const club = existingRes.rows[0];
    if (!club) throw notFound('Club not found.');

    const user = req.user!;
    const allowed = await canManageClub(user, id);
    if (!allowed) throw forbidden('You do not manage this club.');

    const isSuper = user.role === 'super_admin';
    const nextStatus = isSuper && req.body.status ? req.body.status : club.status;
    const nextAdminId = isSuper && req.body.adminId !== undefined ? req.body.adminId : club.admin_id;
    const nextName = req.body.name ?? club.name;
    const nextSlug = req.body.name ? slugify(req.body.name) : undefined;

    const updated = await query(
      `UPDATE clubs
       SET name = $1,
           slug = COALESCE($2, slug),
           description = $3,
           category = $4,
           location = $5,
           meeting_schedule = $6,
           contact_email = $7,
           logo_color = $8,
           requires_approval = $9,
           status = $10,
           admin_id = $11,
           updated_at = NOW()
       WHERE id = $12
       RETURNING id, name, slug, description, category, location, meeting_schedule AS "meetingSchedule",
                 contact_email AS "contactEmail", logo_color AS "logoColor", requires_approval AS "requiresApproval",
                 status, admin_id AS "adminId", created_at AS "createdAt"`,
      [
        nextName,
        nextSlug ?? null,
        req.body.description ?? club.description,
        req.body.category ?? club.category,
        req.body.location ?? club.location,
        req.body.meetingSchedule ?? club.meeting_schedule,
        req.body.contactEmail ?? club.contact_email,
        req.body.logoColor ?? club.logo_color,
        req.body.requiresApproval ?? club.requires_approval,
        nextStatus,
        nextAdminId,
        id,
      ]
    );

    // Notify club admin if status transitioned from pending to active
    if (isSuper && club.status === 'pending' && nextStatus === 'active' && nextAdminId) {
      await createNotification({
        userId: nextAdminId,
        title: `Club Approved: ${nextName}`,
        message: 'Your club has been approved and is now visible in the campus directory.',
        type: 'club',
        linkUrl: `/clubs/${id}`,
      });
    }

    await logActivity({
      actorId: user.id,
      action: 'club.updated',
      entityType: 'club',
      entityId: id,
      summary: `${user.fullName} updated club "${nextName}"`,
    });

    res.json({ club: updated.rows[0] });
  })
);

// DELETE /api/clubs/:id (super_admin only)
router.delete(
  '/:id',
  authenticate,
  requireRole('super_admin'),
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidUuid(id)) throw badRequest('Invalid club ID.');
    const del = await query<{ name: string }>('DELETE FROM clubs WHERE id = $1 RETURNING name', [id]);
    if (!del.rows[0]) throw notFound('Club not found.');

    await logActivity({
      actorId: req.user!.id,
      action: 'club.deleted',
      entityType: 'club',
      entityId: id,
      summary: `${req.user!.fullName} deleted club "${del.rows[0].name}"`,
    });

    res.json({ message: 'Club deleted successfully.' });
  })
);

// POST /api/clubs/:id/join
router.post(
  '/:id/join',
  authenticate,
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidUuid(id)) throw badRequest('Invalid club ID.');

    const clubRes = await query<{
      id: string;
      name: string;
      status: string;
      requires_approval: boolean;
      admin_id: string | null;
    }>('SELECT id, name, status, requires_approval, admin_id FROM clubs WHERE id = $1', [id]);
    const club = clubRes.rows[0];
    if (!club) throw notFound('Club not found.');
    if (club.status !== 'active') {
      throw badRequest('This club is not currently accepting new members.');
    }

    const user = req.user!;
    const existing = await query<{ id: string; status: string }>(
      'SELECT id, status FROM club_memberships WHERE club_id = $1 AND user_id = $2',
      [id, user.id]
    );

    const targetStatus = club.requires_approval ? 'pending' : 'approved';

    if (existing.rows[0]) {
      const curr = existing.rows[0];
      if (curr.status === 'approved') {
        throw conflict('You are already a member of this club.');
      }
      if (curr.status === 'pending') {
        throw conflict('Your membership request is already pending review.');
      }
      // Re-apply after previous rejection
      await query(
        "UPDATE club_memberships SET status = $1, role = 'member', updated_at = NOW() WHERE id = $2",
        [targetStatus, curr.id]
      );
    } else {
      await query(
        `INSERT INTO club_memberships (id, club_id, user_id, role, status)
         VALUES ($1, $2, $3, 'member', $4)`,
        [crypto.randomUUID(), id, user.id, targetStatus]
      );
    }

    if (targetStatus === 'pending' && club.admin_id) {
      await createNotification({
        userId: club.admin_id,
        title: `New Membership Request`,
        message: `${user.fullName} requested to join ${club.name}.`,
        type: 'club',
        linkUrl: `/clubs/${club.id}`,
      });
    } else if (targetStatus === 'approved') {
      await createNotification({
        userId: user.id,
        title: `Joined ${club.name}`,
        message: 'Welcome to the club! Check out upcoming events and announcements.',
        type: 'club',
        linkUrl: `/clubs/${club.id}`,
      });
    }

    await logActivity({
      actorId: user.id,
      action: targetStatus === 'pending' ? 'club.requested' : 'club.joined',
      entityType: 'club',
      entityId: club.id,
      summary: `${user.fullName} ${targetStatus === 'pending' ? 'requested to join' : 'joined'} ${club.name}`,
    });

    res.status(201).json({
      status: targetStatus,
      message:
        targetStatus === 'pending'
          ? 'Membership request submitted for club admin approval.'
          : `You have joined ${club.name}!`,
    });
  })
);

// POST /api/clubs/:id/leave
router.post(
  '/:id/leave',
  authenticate,
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidUuid(id)) throw badRequest('Invalid club ID.');

    const del = await query(
      'DELETE FROM club_memberships WHERE club_id = $1 AND user_id = $2 RETURNING id',
      [id, req.user!.id]
    );
    if (!del.rows[0]) {
      throw notFound('Membership not found.');
    }
    res.json({ message: 'You have left the club.' });
  })
);

// PATCH /api/clubs/:id/members/:membershipId
router.patch(
  '/:id/members/:membershipId',
  authenticate,
  validateBody(memberActionSchema),
  asyncHandler(async (req, res) => {
    const { id, membershipId } = req.params;
    if (!isValidUuid(id) || !isValidUuid(membershipId)) throw badRequest('Invalid identifier.');

    const allowed = await canManageClub(req.user!, id);
    if (!allowed) throw forbidden('You do not manage this club.');

    const mRes = await query<{
      id: string;
      user_id: string;
      status: string;
      role: string;
      club_name: string;
    }>(
      `SELECT cm.id, cm.user_id, cm.status, cm.role, c.name AS club_name
       FROM club_memberships cm
       JOIN clubs c ON c.id = cm.club_id
       WHERE cm.id = $1 AND cm.club_id = $2`,
      [membershipId, id]
    );
    const membership = mRes.rows[0];
    if (!membership) throw notFound('Membership record not found.');

    const nextStatus = req.body.status ?? membership.status;
    const nextRole = req.body.role ?? membership.role;

    const updated = await query(
      `UPDATE club_memberships
       SET status = $1, role = $2, updated_at = NOW()
       WHERE id = $3
       RETURNING id, club_id AS "clubId", user_id AS "userId", role, status, joined_at AS "joinedAt"`,
      [nextStatus, nextRole, membershipId]
    );

    if (req.body.status && req.body.status !== membership.status) {
      await createNotification({
        userId: membership.user_id,
        title:
          req.body.status === 'approved'
            ? `Welcome to ${membership.club_name}!`
            : `Membership Update: ${membership.club_name}`,
        message:
          req.body.status === 'approved'
            ? 'Your membership request has been approved.'
            : 'Your membership request was not approved at this time.',
        type: 'club',
        linkUrl: `/clubs/${id}`,
      });
    }

    res.json({ membership: updated.rows[0] });
  })
);

// DELETE /api/clubs/:id/members/:membershipId
router.delete(
  '/:id/members/:membershipId',
  authenticate,
  asyncHandler(async (req, res) => {
    const { id, membershipId } = req.params;
    if (!isValidUuid(id) || !isValidUuid(membershipId)) throw badRequest('Invalid identifier.');

    const allowed = await canManageClub(req.user!, id);
    if (!allowed) throw forbidden('You do not manage this club.');

    const del = await query(
      'DELETE FROM club_memberships WHERE id = $1 AND club_id = $2 RETURNING id',
      [membershipId, id]
    );
    if (!del.rows[0]) throw notFound('Membership record not found.');
    res.json({ message: 'Member removed from club.' });
  })
);

export default router;
