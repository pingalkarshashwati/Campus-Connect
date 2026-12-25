import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import {
  authenticate,
  optionalAuthenticate,
  canManageClub,
} from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { asyncHandler, isValidUuid, generateTicketCode } from '../utils/helpers.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { createNotification, logActivity } from '../services/notifications.js';

const router = Router();

const eventBaseSchema = z.object({
  clubId: z.string().uuid('Please select a valid club.'),
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(2000),
  category: z.string().trim().min(2).max(50),
  location: z.string().trim().min(2).max(150),
  startTime: z.string().datetime({ offset: true }).or(z.string().min(10)),
  endTime: z.string().datetime({ offset: true }).or(z.string().min(10)),
  capacity: z.coerce.number().int().min(1).max(10000),
  registrationDeadline: z.string().nullable().optional(),
  status: z.enum(['draft', 'published', 'cancelled', 'completed']).default('published'),
  isFeatured: z.boolean().optional().default(false),
});

const updateEventSchema = eventBaseSchema.partial();

const attendeeStatusSchema = z.object({
  status: z.enum(['registered', 'attended', 'cancelled', 'no_show']),
});

function parseIsoDate(value: string, label: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw badRequest(`Invalid ${label} date.`);
  }
  return date;
}

// GET /api/events/my/registrations — must come before /:id
router.get(
  '/my/registrations',
  authenticate,
  asyncHandler(async (req, res) => {
    const result = await query(
      `SELECT
        er.id AS "registrationId",
        er.status AS "registrationStatus",
        er.ticket_code AS "ticketCode",
        er.registered_at AS "registeredAt",
        er.checked_in_at AS "checkedInAt",
        e.id AS "eventId",
        e.title,
        e.category,
        e.location,
        e.start_time AS "startTime",
        e.end_time AS "endTime",
        e.status AS "eventStatus",
        e.capacity,
        c.id AS "clubId",
        c.name AS "clubName",
        c.logo_color AS "clubColor",
        (SELECT COUNT(*)::int FROM event_registrations x WHERE x.event_id = e.id AND x.status IN ('registered', 'attended')) AS "registeredCount"
      FROM event_registrations er
      JOIN events e ON e.id = er.event_id
      JOIN clubs c ON c.id = e.club_id
      WHERE er.user_id = $1
      ORDER BY e.start_time DESC`,
      [req.user!.id]
    );
    res.json({ registrations: result.rows });
  })
);

// GET /api/events
router.get(
  '/',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const clubId = typeof req.query.clubId === 'string' ? req.query.clubId.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const timeframe = typeof req.query.timeframe === 'string' ? req.query.timeframe.trim() : '';
    const managed = req.query.managed === 'true';

    const params: unknown[] = [];
    const conditions: string[] = [];
    const user = req.user;

    if (search) {
      params.push(`%${search}%`);
      const p = `$${params.length}`;
      conditions.push(`(e.title ILIKE ${p} OR e.description ILIKE ${p} OR e.location ILIKE ${p} OR c.name ILIKE ${p})`);
    }

    if (category && category !== 'all') {
      params.push(category);
      conditions.push(`e.category = $${params.length}`);
    }

    if (clubId && isValidUuid(clubId)) {
      params.push(clubId);
      conditions.push(`e.club_id = $${params.length}`);
    }

    if (timeframe === 'upcoming') {
      conditions.push(`e.end_time >= NOW()`);
    } else if (timeframe === 'past') {
      conditions.push(`e.end_time < NOW()`);
    }

    if (managed && user) {
      if (user.role !== 'super_admin') {
        params.push(user.id);
        const p = `$${params.length}`;
        conditions.push(
          `(c.admin_id = ${p} OR EXISTS (SELECT 1 FROM club_memberships m WHERE m.club_id = c.id AND m.user_id = ${p} AND m.role = 'officer' AND m.status = 'approved'))`
        );
      }
    }

    if (status && status !== 'all') {
      params.push(status);
      conditions.push(`e.status = $${params.length}`);
    } else if (!managed && user?.role !== 'super_admin') {
      // Hide drafts from general browse unless user manages that club
      if (user) {
        params.push(user.id);
        conditions.push(`(e.status != 'draft' OR c.admin_id = $${params.length})`);
      } else {
        conditions.push(`e.status IN ('published', 'completed')`);
      }
    }

    let userSelect = `NULL::text AS my_registration_status, NULL::text AS my_ticket_code`;
    if (user) {
      params.push(user.id);
      const uParam = `$${params.length}`;
      userSelect = `
        (SELECT er.status FROM event_registrations er WHERE er.event_id = e.id AND er.user_id = ${uParam} LIMIT 1) AS my_registration_status,
        (SELECT er.ticket_code FROM event_registrations er WHERE er.event_id = e.id AND er.user_id = ${uParam} LIMIT 1) AS my_ticket_code
      `;
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const sql = `
      SELECT
        e.id,
        e.club_id AS "clubId",
        c.name AS "clubName",
        c.logo_color AS "clubColor",
        e.title,
        e.description,
        e.category,
        e.location,
        e.start_time AS "startTime",
        e.end_time AS "endTime",
        e.capacity,
        e.registration_deadline AS "registrationDeadline",
        e.status,
        e.is_featured AS "isFeatured",
        e.created_at AS "createdAt",
        (SELECT COUNT(*)::int FROM event_registrations er WHERE er.event_id = e.id AND er.status IN ('registered', 'attended')) AS "registeredCount",
        (SELECT COUNT(*)::int FROM event_registrations er WHERE er.event_id = e.id AND er.status = 'attended') AS "attendedCount",
        ${userSelect}
      FROM events e
      JOIN clubs c ON c.id = e.club_id
      ${whereClause}
      ORDER BY
        CASE WHEN e.end_time >= NOW() AND e.status = 'published' THEN 0 ELSE 1 END,
        e.is_featured DESC,
        e.start_time ASC
    `;

    const result = await query(sql, params);
    const categoriesRes = await query<{ category: string }>(
      'SELECT DISTINCT category FROM events ORDER BY category ASC'
    );

    res.json({
      events: result.rows.map((r) => ({
        ...r,
        myRegistrationStatus: r.my_registration_status ?? null,
        myTicketCode: r.my_ticket_code ?? null,
        my_registration_status: undefined,
        my_ticket_code: undefined,
      })),
      categories: categoriesRes.rows.map((c) => c.category),
    });
  })
);

// GET /api/events/:id
router.get(
  '/:id',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidUuid(id)) throw badRequest('Invalid event ID.');

    const eventRes = await query<{
      id: string;
      clubId: string;
      clubName: string;
      clubColor: string;
      title: string;
      description: string;
      category: string;
      location: string;
      startTime: string;
      endTime: string;
      capacity: number;
      registrationDeadline: string | null;
      status: string;
      isFeatured: boolean;
      createdBy: string | null;
      organizerName: string | null;
      registeredCount: number;
      attendedCount: number;
    }>(
      `SELECT
        e.id,
        e.club_id AS "clubId",
        c.name AS "clubName",
        c.logo_color AS "clubColor",
        e.title,
        e.description,
        e.category,
        e.location,
        e.start_time AS "startTime",
        e.end_time AS "endTime",
        e.capacity,
        e.registration_deadline AS "registrationDeadline",
        e.status,
        e.is_featured AS "isFeatured",
        e.created_by AS "createdBy",
        u.full_name AS "organizerName",
        (SELECT COUNT(*)::int FROM event_registrations er WHERE er.event_id = e.id AND er.status IN ('registered', 'attended')) AS "registeredCount",
        (SELECT COUNT(*)::int FROM event_registrations er WHERE er.event_id = e.id AND er.status = 'attended') AS "attendedCount"
      FROM events e
      JOIN clubs c ON c.id = e.club_id
      LEFT JOIN users u ON u.id = e.created_by
      WHERE e.id = $1`,
      [id]
    );

    const event = eventRes.rows[0];
    if (!event) throw notFound('Event not found.');

    const canManage = req.user ? await canManageClub(req.user, event.clubId) : false;

    let myRegistration: {
      id: string;
      status: string;
      ticketCode: string;
      registeredAt: string;
      checkedInAt: string | null;
    } | null = null;

    if (req.user) {
      const regRes = await query<{
        id: string;
        status: string;
        ticketCode: string;
        registeredAt: string;
        checkedInAt: string | null;
      }>(
        `SELECT id, status, ticket_code AS "ticketCode", registered_at AS "registeredAt", checked_in_at AS "checkedInAt"
         FROM event_registrations WHERE event_id = $1 AND user_id = $2`,
        [id, req.user.id]
      );
      myRegistration = regRes.rows[0] || null;
    }

    res.json({
      event: {
        ...event,
        canManage,
        myRegistration,
      },
    });
  })
);

// POST /api/events
router.post(
  '/',
  authenticate,
  validateBody(eventBaseSchema),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const allowed = await canManageClub(user, req.body.clubId);
    if (!allowed) {
      throw forbidden('You must be an admin of this club or a super admin to create events.');
    }

    const start = parseIsoDate(req.body.startTime, 'start time');
    const end = parseIsoDate(req.body.endTime, 'end time');
    if (end <= start) {
      throw badRequest('End time must be after start time.');
    }

    let deadline: string | null = null;
    if (req.body.registrationDeadline) {
      deadline = parseIsoDate(req.body.registrationDeadline, 'registration deadline').toISOString();
    }

    const isFeatured = user.role === 'super_admin' ? Boolean(req.body.isFeatured) : false;
    const id = crypto.randomUUID();

    const inserted = await query(
      `INSERT INTO events (id, club_id, title, description, category, location, start_time, end_time, capacity, registration_deadline, status, is_featured, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       RETURNING id, club_id AS "clubId", title, description, category, location, start_time AS "startTime",
                 end_time AS "endTime", capacity, registration_deadline AS "registrationDeadline",
                 status, is_featured AS "isFeatured", created_at AS "createdAt"`,
      [
        id,
        req.body.clubId,
        req.body.title,
        req.body.description,
        req.body.category,
        req.body.location,
        start.toISOString(),
        end.toISOString(),
        req.body.capacity,
        deadline,
        req.body.status,
        isFeatured,
        user.id,
      ]
    );

    if (req.body.status === 'published') {
      const members = await query<{ user_id: string }>(
        "SELECT user_id FROM club_memberships WHERE club_id = $1 AND status = 'approved' AND user_id != $2",
        [req.body.clubId, user.id]
      );
      for (const m of members.rows) {
        await createNotification({
          userId: m.user_id,
          title: `New Event: ${req.body.title}`,
          message: `A new event has been scheduled at ${req.body.location}. Reserve your seat now.`,
          type: 'event',
          linkUrl: `/events/${id}`,
        });
      }
    }

    await logActivity({
      actorId: user.id,
      action: 'event.created',
      entityType: 'event',
      entityId: id,
      summary: `${user.fullName} created event "${req.body.title}"`,
    });

    res.status(201).json({ event: inserted.rows[0] });
  })
);

// PATCH /api/events/:id
router.patch(
  '/:id',
  authenticate,
  validateBody(updateEventSchema),
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidUuid(id)) throw badRequest('Invalid event ID.');

    const existingRes = await query<{
      id: string;
      club_id: string;
      title: string;
      description: string;
      category: string;
      location: string;
      start_time: string;
      end_time: string;
      capacity: number;
      registration_deadline: string | null;
      status: string;
      is_featured: boolean;
    }>('SELECT * FROM events WHERE id = $1', [id]);
    const existing = existingRes.rows[0];
    if (!existing) throw notFound('Event not found.');

    const allowed = await canManageClub(req.user!, existing.club_id);
    if (!allowed) throw forbidden('You do not have permission to edit this event.');

    const start = req.body.startTime ? parseIsoDate(req.body.startTime, 'start time') : new Date(existing.start_time);
    const end = req.body.endTime ? parseIsoDate(req.body.endTime, 'end time') : new Date(existing.end_time);
    if (end <= start) throw badRequest('End time must be after start time.');

    let deadline = existing.registration_deadline;
    if (req.body.registrationDeadline !== undefined) {
      deadline = req.body.registrationDeadline
        ? parseIsoDate(req.body.registrationDeadline, 'registration deadline').toISOString()
        : null;
    }

    const nextFeatured =
      req.user!.role === 'super_admin' && req.body.isFeatured !== undefined
        ? req.body.isFeatured
        : existing.is_featured;

    const updated = await query(
      `UPDATE events
       SET title = $1,
           description = $2,
           category = $3,
           location = $4,
           start_time = $5,
           end_time = $6,
           capacity = $7,
           registration_deadline = $8,
           status = $9,
           is_featured = $10,
           updated_at = NOW()
       WHERE id = $11
       RETURNING id, club_id AS "clubId", title, description, category, location, start_time AS "startTime",
                 end_time AS "endTime", capacity, registration_deadline AS "registrationDeadline",
                 status, is_featured AS "isFeatured"`,
      [
        req.body.title ?? existing.title,
        req.body.description ?? existing.description,
        req.body.category ?? existing.category,
        req.body.location ?? existing.location,
        start.toISOString(),
        end.toISOString(),
        req.body.capacity ?? existing.capacity,
        deadline,
        req.body.status ?? existing.status,
        nextFeatured,
        id,
      ]
    );

    if (req.body.status === 'cancelled' && existing.status !== 'cancelled') {
      const attendees = await query<{ user_id: string }>(
        "SELECT user_id FROM event_registrations WHERE event_id = $1 AND status = 'registered'",
        [id]
      );
      for (const a of attendees.rows) {
        await createNotification({
          userId: a.user_id,
          title: `Event Cancelled: ${existing.title}`,
          message: 'An event you registered for has been cancelled by the organizer.',
          type: 'event',
          linkUrl: `/events/${id}`,
        });
      }
    }

    res.json({ event: updated.rows[0] });
  })
);

// DELETE /api/events/:id
router.delete(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidUuid(id)) throw badRequest('Invalid event ID.');

    const existing = await query<{ club_id: string; title: string }>(
      'SELECT club_id, title FROM events WHERE id = $1',
      [id]
    );
    if (!existing.rows[0]) throw notFound('Event not found.');

    const allowed = await canManageClub(req.user!, existing.rows[0].club_id);
    if (!allowed) throw forbidden('You do not have permission to delete this event.');

    await query('DELETE FROM events WHERE id = $1', [id]);
    await logActivity({
      actorId: req.user!.id,
      action: 'event.deleted',
      entityType: 'event',
      entityId: id,
      summary: `${req.user!.fullName} deleted event "${existing.rows[0].title}"`,
    });
    res.json({ message: 'Event deleted successfully.' });
  })
);

// POST /api/events/:id/register (transactional capacity & duplicate guard)
router.post(
  '/:id/register',
  authenticate,
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidUuid(id)) throw badRequest('Invalid event ID.');

    const user = req.user!;

    const registration = await withTransaction(async (client) => {
      const eventRes = await client.query<{
        id: string;
        title: string;
        status: string;
        capacity: number;
        registration_deadline: string | null;
        start_time: string;
      }>(
        'SELECT id, title, status, capacity, registration_deadline, start_time FROM events WHERE id = $1 FOR UPDATE',
        [id]
      );
      const event = eventRes.rows[0];
      if (!event) throw notFound('Event not found.');
      if (event.status !== 'published') {
        throw badRequest('Registrations are only open for published events.');
      }
      if (event.registration_deadline && new Date(event.registration_deadline) < new Date()) {
        throw badRequest('The registration deadline for this event has passed.');
      }

      const existingRes = await client.query<{ id: string; status: string; ticket_code: string }>(
        'SELECT id, status, ticket_code FROM event_registrations WHERE event_id = $1 AND user_id = $2',
        [id, user.id]
      );
      const existing = existingRes.rows[0];
      if (existing && (existing.status === 'registered' || existing.status === 'attended')) {
        throw conflict('You are already registered for this event.');
      }

      const countRes = await client.query<{ count: string }>(
        "SELECT COUNT(*)::text AS count FROM event_registrations WHERE event_id = $1 AND status IN ('registered', 'attended')",
        [id]
      );
      if (Number(countRes.rows[0]?.count || 0) >= event.capacity) {
        throw conflict('This event has reached full capacity.');
      }

      if (existing) {
        const updated = await client.query(
          `UPDATE event_registrations
           SET status = 'registered', registered_at = NOW(), checked_in_at = NULL
           WHERE id = $1
           RETURNING id, event_id AS "eventId", status, ticket_code AS "ticketCode", registered_at AS "registeredAt"`,
          [existing.id]
        );
        return { reg: updated.rows[0], title: event.title };
      }

      const ticketCode = generateTicketCode();
      const inserted = await client.query(
        `INSERT INTO event_registrations (id, event_id, user_id, status, ticket_code)
         VALUES ($1, $2, $3, 'registered', $4)
         RETURNING id, event_id AS "eventId", status, ticket_code AS "ticketCode", registered_at AS "registeredAt"`,
        [crypto.randomUUID(), id, user.id, ticketCode]
      );
      return { reg: inserted.rows[0], title: event.title };
    });

    await createNotification({
      userId: user.id,
      title: `Seat Confirmed: ${registration.title}`,
      message: `Your registration is confirmed! Present ticket code ${registration.reg.ticketCode} at check-in.`,
      type: 'registration',
      linkUrl: `/events/${id}`,
    });

    await logActivity({
      actorId: user.id,
      action: 'event.registered',
      entityType: 'event',
      entityId: id,
      summary: `${user.fullName} registered for "${registration.title}"`,
    });

    res.status(201).json({
      registration: registration.reg,
      message: 'Successfully registered for this event!',
    });
  })
);

// DELETE /api/events/:id/register (cancel own registration)
router.delete(
  '/:id/register',
  authenticate,
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidUuid(id)) throw badRequest('Invalid event ID.');

    const updated = await query(
      `UPDATE event_registrations
       SET status = 'cancelled'
       WHERE event_id = $1 AND user_id = $2 AND status = 'registered'
       RETURNING id`,
      [id, req.user!.id]
    );

    if (!updated.rows[0]) {
      throw notFound('No active registration found to cancel.');
    }

    res.json({ message: 'Registration cancelled.' });
  })
);

// GET /api/events/:id/attendees (club admin or super admin)
router.get(
  '/:id/attendees',
  authenticate,
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidUuid(id)) throw badRequest('Invalid event ID.');

    const eventRes = await query<{ club_id: string }>('SELECT club_id FROM events WHERE id = $1', [id]);
    if (!eventRes.rows[0]) throw notFound('Event not found.');

    const allowed = await canManageClub(req.user!, eventRes.rows[0].club_id);
    if (!allowed) throw forbidden('Only the club admin or super admin can view the attendee list.');

    const attendees = await query(
      `SELECT
        er.id,
        er.user_id AS "userId",
        u.full_name AS "fullName",
        u.email,
        u.department,
        u.graduation_year AS "graduationYear",
        u.avatar_color AS "avatarColor",
        er.status,
        er.ticket_code AS "ticketCode",
        er.registered_at AS "registeredAt",
        er.checked_in_at AS "checkedInAt"
      FROM event_registrations er
      JOIN users u ON u.id = er.user_id
      WHERE er.event_id = $1
      ORDER BY er.registered_at DESC`,
      [id]
    );

    res.json({ attendees: attendees.rows });
  })
);

// PATCH /api/events/:id/attendees/:registrationId
router.patch(
  '/:id/attendees/:registrationId',
  authenticate,
  validateBody(attendeeStatusSchema),
  asyncHandler(async (req, res) => {
    const { id, registrationId } = req.params;
    if (!isValidUuid(id) || !isValidUuid(registrationId)) throw badRequest('Invalid identifier.');

    const eventRes = await query<{ club_id: string }>('SELECT club_id FROM events WHERE id = $1', [id]);
    if (!eventRes.rows[0]) throw notFound('Event not found.');

    const allowed = await canManageClub(req.user!, eventRes.rows[0].club_id);
    if (!allowed) throw forbidden('You do not have permission to manage attendance for this event.');

    const checkedInAt = req.body.status === 'attended' ? new Date().toISOString() : null;
    const updated = await query(
      `UPDATE event_registrations
       SET status = $1, checked_in_at = $2
       WHERE id = $3 AND event_id = $4
       RETURNING id, status, ticket_code AS "ticketCode", checked_in_at AS "checkedInAt"`,
      [req.body.status, checkedInAt, registrationId, id]
    );

    if (!updated.rows[0]) throw notFound('Registration record not found.');
    res.json({ attendee: updated.rows[0] });
  })
);

// GET /api/events/:id/attendees/export (CSV)
router.get(
  '/:id/attendees/export',
  authenticate,
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidUuid(id)) throw badRequest('Invalid event ID.');

    const eventRes = await query<{ club_id: string; title: string }>(
      'SELECT club_id, title FROM events WHERE id = $1',
      [id]
    );
    if (!eventRes.rows[0]) throw notFound('Event not found.');

    const allowed = await canManageClub(req.user!, eventRes.rows[0].club_id);
    if (!allowed) throw forbidden('You do not have permission to export attendees.');

    const rows = await query<{
      full_name: string;
      email: string;
      department: string;
      status: string;
      ticket_code: string;
      registered_at: string;
      checked_in_at: string | null;
    }>(
      `SELECT u.full_name, u.email, u.department, er.status, er.ticket_code, er.registered_at, er.checked_in_at
       FROM event_registrations er
       JOIN users u ON u.id = er.user_id
       WHERE er.event_id = $1
       ORDER BY u.full_name ASC`,
      [id]
    );

    const escapeCsv = (val: string | null | undefined) =>
      `"${String(val ?? '').replace(/"/g, '""')}"`;

    const lines = [
      'Full Name,Email,Department,Status,Ticket Code,Registered At,Checked In At',
      ...rows.rows.map((r) =>
        [
          escapeCsv(r.full_name),
          escapeCsv(r.email),
          escapeCsv(r.department),
          escapeCsv(r.status),
          escapeCsv(r.ticket_code),
          escapeCsv(r.registered_at),
          escapeCsv(r.checked_in_at),
        ].join(',')
      ),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="attendees-${id.slice(0, 8)}.csv"`
    );
    res.send(lines.join('\n'));
  })
);

export default router;
