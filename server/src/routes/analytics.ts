import { Router } from 'express';
import { query } from '../db/index.js';
import { authenticate, getManagedClubIds } from '../middleware/auth.js';
import { asyncHandler } from '../utils/helpers.js';

const router = Router();

function buildMonthSeries(rows: Array<{ month: string; count: number; attended?: number }>) {
  const now = new Date();
  const map = new Map(rows.map((r) => [r.month, r]));
  const series: Array<{ month: string; label: string; count: number; attended: number }> = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleString('en-US', { month: 'short' });
    const row = map.get(key);
    series.push({
      month: key,
      label,
      count: Number(row?.count || 0),
      attended: Number(row?.attended || 0),
    });
  }
  return series;
}

// GET /api/analytics/dashboard — returns tailored real-DB analytics for the current role
router.get(
  '/dashboard',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = req.user!;

    if (user.role === 'student') {
      const [countsRes, upcomingRes, clubsRes, trendRes, announcementsRes] = await Promise.all([
        query<{
          registered_events: number;
          attended_events: number;
          joined_clubs: number;
          pending_clubs: number;
          unread_notifications: number;
        }>(
          `SELECT
            (SELECT COUNT(*)::int FROM event_registrations WHERE user_id = $1 AND status = 'registered') AS registered_events,
            (SELECT COUNT(*)::int FROM event_registrations WHERE user_id = $1 AND status = 'attended') AS attended_events,
            (SELECT COUNT(*)::int FROM club_memberships WHERE user_id = $1 AND status = 'approved') AS joined_clubs,
            (SELECT COUNT(*)::int FROM club_memberships WHERE user_id = $1 AND status = 'pending') AS pending_clubs,
            (SELECT COUNT(*)::int FROM notifications WHERE user_id = $1 AND is_read = FALSE) AS unread_notifications`,
          [user.id]
        ),
        query(
          `SELECT
            e.id,
            e.title,
            e.category,
            e.location,
            e.start_time AS "startTime",
            e.end_time AS "endTime",
            c.name AS "clubName",
            c.logo_color AS "clubColor",
            er.ticket_code AS "ticketCode",
            er.status AS "registrationStatus"
          FROM event_registrations er
          JOIN events e ON e.id = er.event_id
          JOIN clubs c ON c.id = e.club_id
          WHERE er.user_id = $1 AND er.status = 'registered' AND e.end_time >= NOW()
          ORDER BY e.start_time ASC
          LIMIT 5`,
          [user.id]
        ),
        query(
          `SELECT
            c.id,
            c.name,
            c.category,
            c.logo_color AS "logoColor",
            cm.role,
            cm.status,
            (SELECT COUNT(*)::int FROM club_memberships m WHERE m.club_id = c.id AND m.status = 'approved') AS "memberCount"
          FROM club_memberships cm
          JOIN clubs c ON c.id = cm.club_id
          WHERE cm.user_id = $1 AND cm.status IN ('approved', 'pending')
          ORDER BY CASE cm.status WHEN 'approved' THEN 0 ELSE 1 END, c.name ASC`,
          [user.id]
        ),
        query<{ month: string; count: number; attended: number }>(
          `SELECT
            TO_CHAR(date_trunc('month', registered_at), 'YYYY-MM') AS month,
            COUNT(*)::int AS count,
            COUNT(*) FILTER (WHERE status = 'attended')::int AS attended
          FROM event_registrations
          WHERE user_id = $1 AND status != 'cancelled'
          GROUP BY 1
          ORDER BY 1 ASC`,
          [user.id]
        ),
        query(
          `SELECT
            a.id, a.title, a.content, a.priority, a.scope, a.is_pinned AS "isPinned",
            a.created_at AS "createdAt", c.name AS "clubName", u.full_name AS "authorName"
          FROM announcements a
          LEFT JOIN clubs c ON c.id = a.club_id
          LEFT JOIN users u ON u.id = a.author_id
          WHERE a.scope = 'campus'
             OR EXISTS (SELECT 1 FROM club_memberships cm WHERE cm.club_id = a.club_id AND cm.user_id = $1 AND cm.status = 'approved')
          ORDER BY a.is_pinned DESC, a.created_at DESC
          LIMIT 4`,
          [user.id]
        ),
      ]);

      const c = countsRes.rows[0];
      const totalEligible = Number(c.registered_events) + Number(c.attended_events);
      return res.json({
        role: 'student',
        stats: {
          registeredEvents: Number(c.registered_events),
          attendedEvents: Number(c.attended_events),
          joinedClubs: Number(c.joined_clubs),
          pendingClubs: Number(c.pending_clubs),
          unreadNotifications: Number(c.unread_notifications),
          totalParticipation: totalEligible,
        },
        upcomingEvents: upcomingRes.rows,
        myClubs: clubsRes.rows,
        activityTrend: buildMonthSeries(trendRes.rows),
        recentAnnouncements: announcementsRes.rows,
      });
    }

    if (user.role === 'club_admin') {
      const managedClubIds = await getManagedClubIds(user);

      if (managedClubIds.length === 0) {
        return res.json({
          role: 'club_admin',
          stats: {
            managedClubs: 0,
            totalMembers: 0,
            pendingRequests: 0,
            upcomingEvents: 0,
            totalRegistrations: 0,
            attendanceRate: 0,
          },
          clubs: [],
          eventsChart: [],
          registrationTrend: buildMonthSeries([]),
          pendingMemberships: [],
          recentEvents: [],
        });
      }

      const [statsRes, clubsRes, eventsChartRes, trendRes, pendingRes, recentEventsRes] =
        await Promise.all([
          query<{
            total_members: number;
            pending_requests: number;
            upcoming_events: number;
            total_registrations: number;
            attended_count: number;
            resolved_count: number;
          }>(
            `SELECT
              (SELECT COUNT(*)::int FROM club_memberships WHERE club_id = ANY($1::uuid[]) AND status = 'approved') AS total_members,
              (SELECT COUNT(*)::int FROM club_memberships WHERE club_id = ANY($1::uuid[]) AND status = 'pending') AS pending_requests,
              (SELECT COUNT(*)::int FROM events WHERE club_id = ANY($1::uuid[]) AND status = 'published' AND end_time >= NOW()) AS upcoming_events,
              (SELECT COUNT(*)::int FROM event_registrations er JOIN events e ON e.id = er.event_id WHERE e.club_id = ANY($1::uuid[]) AND er.status IN ('registered', 'attended', 'no_show')) AS total_registrations,
              (SELECT COUNT(*)::int FROM event_registrations er JOIN events e ON e.id = er.event_id WHERE e.club_id = ANY($1::uuid[]) AND er.status = 'attended') AS attended_count,
              (SELECT COUNT(*)::int FROM event_registrations er JOIN events e ON e.id = er.event_id WHERE e.club_id = ANY($1::uuid[]) AND er.status IN ('attended', 'no_show')) AS resolved_count`,
            [managedClubIds]
          ),
          query(
            `SELECT
              c.id, c.name, c.category, c.status, c.logo_color AS "logoColor",
              (SELECT COUNT(*)::int FROM club_memberships m WHERE m.club_id = c.id AND m.status = 'approved') AS "memberCount",
              (SELECT COUNT(*)::int FROM club_memberships m WHERE m.club_id = c.id AND m.status = 'pending') AS "pendingCount",
              (SELECT COUNT(*)::int FROM events e WHERE e.club_id = c.id) AS "eventCount"
            FROM clubs c
            WHERE c.id = ANY($1::uuid[])
            ORDER BY c.name ASC`,
            [managedClubIds]
          ),
          query(
            `SELECT
              e.id,
              e.title,
              e.capacity,
              (SELECT COUNT(*)::int FROM event_registrations er WHERE er.event_id = e.id AND er.status IN ('registered', 'attended')) AS registered,
              (SELECT COUNT(*)::int FROM event_registrations er WHERE er.event_id = e.id AND er.status = 'attended') AS attended
            FROM events e
            WHERE e.club_id = ANY($1::uuid[])
            ORDER BY e.start_time DESC
            LIMIT 8`,
            [managedClubIds]
          ),
          query<{ month: string; count: number; attended: number }>(
            `SELECT
              TO_CHAR(date_trunc('month', er.registered_at), 'YYYY-MM') AS month,
              COUNT(*)::int AS count,
              COUNT(*) FILTER (WHERE er.status = 'attended')::int AS attended
            FROM event_registrations er
            JOIN events e ON e.id = er.event_id
            WHERE e.club_id = ANY($1::uuid[]) AND er.status != 'cancelled'
            GROUP BY 1
            ORDER BY 1 ASC`,
            [managedClubIds]
          ),
          query(
            `SELECT
              cm.id,
              cm.club_id AS "clubId",
              c.name AS "clubName",
              u.full_name AS "userName",
              u.email AS "userEmail",
              u.department,
              cm.joined_at AS "requestedAt"
            FROM club_memberships cm
            JOIN clubs c ON c.id = cm.club_id
            JOIN users u ON u.id = cm.user_id
            WHERE cm.club_id = ANY($1::uuid[]) AND cm.status = 'pending'
            ORDER BY cm.joined_at ASC
            LIMIT 10`,
            [managedClubIds]
          ),
          query(
            `SELECT
              e.id, e.title, e.start_time AS "startTime", e.status, e.capacity,
              c.name AS "clubName",
              (SELECT COUNT(*)::int FROM event_registrations er WHERE er.event_id = e.id AND er.status IN ('registered', 'attended')) AS "registeredCount"
            FROM events e
            JOIN clubs c ON c.id = e.club_id
            WHERE e.club_id = ANY($1::uuid[])
            ORDER BY e.start_time DESC
            LIMIT 6`,
            [managedClubIds]
          ),
        ]);

      const s = statsRes.rows[0];
      const attendanceRate =
        s.resolved_count > 0 ? Math.round((s.attended_count / s.resolved_count) * 100) : 0;

      return res.json({
        role: 'club_admin',
        stats: {
          managedClubs: managedClubIds.length,
          totalMembers: Number(s.total_members),
          pendingRequests: Number(s.pending_requests),
          upcomingEvents: Number(s.upcoming_events),
          totalRegistrations: Number(s.total_registrations),
          attendanceRate,
        },
        clubs: clubsRes.rows,
        eventsChart: eventsChartRes.rows,
        registrationTrend: buildMonthSeries(trendRes.rows),
        pendingMemberships: pendingRes.rows,
        recentEvents: recentEventsRes.rows,
      });
    }

    // Super Admin — platform-wide analytics
    const [
      totalsRes,
      categoryRes,
      statusRes,
      trendRes,
      topClubsRes,
      pendingClubsRes,
      activityRes,
    ] = await Promise.all([
      query<{
        total_users: number;
        total_students: number;
        active_clubs: number;
        pending_clubs: number;
        total_events: number;
        upcoming_events: number;
        total_registrations: number;
        attended_count: number;
        resolved_count: number;
        total_announcements: number;
      }>(`
        SELECT
          (SELECT COUNT(*)::int FROM users WHERE is_active = TRUE) AS total_users,
          (SELECT COUNT(*)::int FROM users WHERE role = 'student' AND is_active = TRUE) AS total_students,
          (SELECT COUNT(*)::int FROM clubs WHERE status = 'active') AS active_clubs,
          (SELECT COUNT(*)::int FROM clubs WHERE status = 'pending') AS pending_clubs,
          (SELECT COUNT(*)::int FROM events) AS total_events,
          (SELECT COUNT(*)::int FROM events WHERE status = 'published' AND end_time >= NOW()) AS upcoming_events,
          (SELECT COUNT(*)::int FROM event_registrations WHERE status IN ('registered', 'attended', 'no_show')) AS total_registrations,
          (SELECT COUNT(*)::int FROM event_registrations WHERE status = 'attended') AS attended_count,
          (SELECT COUNT(*)::int FROM event_registrations WHERE status IN ('attended', 'no_show')) AS resolved_count,
          (SELECT COUNT(*)::int FROM announcements) AS total_announcements
      `),
      query<{ name: string; value: number }>(`
        SELECT category AS name, COUNT(*)::int AS value
        FROM clubs
        GROUP BY category
        ORDER BY value DESC
      `),
      query<{ name: string; value: number }>(`
        SELECT status AS name, COUNT(*)::int AS value
        FROM events
        GROUP BY status
        ORDER BY value DESC
      `),
      query<{ month: string; count: number; attended: number }>(`
        SELECT
          TO_CHAR(date_trunc('month', registered_at), 'YYYY-MM') AS month,
          COUNT(*)::int AS count,
          COUNT(*) FILTER (WHERE status = 'attended')::int AS attended
        FROM event_registrations
        WHERE status != 'cancelled'
        GROUP BY 1
        ORDER BY 1 ASC
      `),
      query(`
        SELECT
          c.id,
          c.name,
          c.category,
          c.logo_color AS "logoColor",
          c.status,
          (SELECT COUNT(*)::int FROM club_memberships m WHERE m.club_id = c.id AND m.status = 'approved') AS members,
          (SELECT COUNT(*)::int FROM events e WHERE e.club_id = c.id) AS events,
          (SELECT COUNT(*)::int FROM event_registrations er JOIN events e ON e.id = er.event_id WHERE e.club_id = c.id AND er.status IN ('registered', 'attended')) AS registrations
        FROM clubs c
        ORDER BY members DESC, registrations DESC
        LIMIT 6
      `),
      query(`
        SELECT c.id, c.name, c.category, c.created_at AS "createdAt", u.full_name AS "adminName"
        FROM clubs c
        LEFT JOIN users u ON u.id = c.admin_id
        WHERE c.status = 'pending'
        ORDER BY c.created_at ASC
      `),
      query(`
        SELECT
          al.id,
          al.action,
          al.entity_type AS "entityType",
          al.entity_id AS "entityId",
          al.summary,
          al.created_at AS "createdAt",
          u.full_name AS "actorName",
          u.avatar_color AS "actorColor"
        FROM activity_logs al
        LEFT JOIN users u ON u.id = al.actor_id
        ORDER BY al.created_at DESC
        LIMIT 12
      `),
    ]);

    const t = totalsRes.rows[0];
    const attendanceRate =
      t.resolved_count > 0 ? Math.round((t.attended_count / t.resolved_count) * 100) : 0;

    return res.json({
      role: 'super_admin',
      stats: {
        totalUsers: Number(t.total_users),
        totalStudents: Number(t.total_students),
        activeClubs: Number(t.active_clubs),
        pendingClubs: Number(t.pending_clubs),
        totalEvents: Number(t.total_events),
        upcomingEvents: Number(t.upcoming_events),
        totalRegistrations: Number(t.total_registrations),
        attendanceRate,
        totalAnnouncements: Number(t.total_announcements),
      },
      clubsByCategory: categoryRes.rows,
      eventsByStatus: statusRes.rows,
      registrationTrend: buildMonthSeries(trendRes.rows),
      topClubs: topClubsRes.rows,
      pendingClubs: pendingClubsRes.rows,
      recentActivity: activityRes.rows,
    });
  })
);

export default router;
