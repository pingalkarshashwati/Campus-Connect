import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { initDatabase, closeDatabase } from '../src/db/index.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedDatabase } from '../src/db/seed.js';
import { createApp } from '../src/app.js';

const app = createApp();

let studentToken = '';
let clubAdminToken = '';
let superAdminToken = '';
let newClubId = '';
let newEventId = '';
let newEventTicket = '';
let regId = '';

beforeAll(async () => {
  await initDatabase({ driver: 'pglite', pglitePath: 'memory://' });
  await runMigrations();
  await seedDatabase();
});

afterAll(async () => {
  await closeDatabase();
});

describe('Health & Auth', () => {
  it('returns healthy status from /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database.ok).toBe(true);
  });

  it('logs in seeded student, club_admin, and super_admin accounts', async () => {
    const s = await request(app)
      .post('/api/auth/login')
      .send({ email: 'student@campusconnect.edu', password: 'Campus@123' });
    expect(s.status).toBe(200);
    expect(s.body.user.role).toBe('student');
    studentToken = s.body.token;

    const ca = await request(app)
      .post('/api/auth/login')
      .send({ email: 'clubadmin@campusconnect.edu', password: 'Campus@123' });
    expect(ca.status).toBe(200);
    expect(ca.body.user.role).toBe('club_admin');
    clubAdminToken = ca.body.token;

    const sa = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@campusconnect.edu', password: 'Campus@123' });
    expect(sa.status).toBe(200);
    expect(sa.body.user.role).toBe('super_admin');
    superAdminToken = sa.body.token;
  });

  it('rejects invalid credentials and prevents missing-token access', async () => {
    const bad = await request(app)
      .post('/api/auth/login')
      .send({ email: 'student@campusconnect.edu', password: 'wrongpassword' });
    expect(bad.status).toBe(401);

    const noAuth = await request(app).get('/api/auth/me');
    expect(noAuth.status).toBe(401);
  });

  it('registers a new student account and rejects duplicate email', async () => {
    const r1 = await request(app).post('/api/auth/register').send({
      email: 'new.student@campusconnect.edu',
      password: 'StrongPassword99',
      fullName: 'Taylor Brooks',
      department: 'Physics',
      graduationYear: 2029,
      role: 'super_admin', // should be ignored!
    });
    expect(r1.status).toBe(201);
    expect(r1.body.user.role).toBe('student');

    const dup = await request(app).post('/api/auth/register').send({
      email: 'new.student@campusconnect.edu',
      password: 'StrongPassword99',
      fullName: 'Taylor Clone',
    });
    expect(dup.status).toBe(409);
  });
});

describe('Authorization (RBAC)', () => {
  it('forbids student from accessing super_admin users endpoint', async () => {
    const res = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(res.status).toBe(403);
  });

  it('forbids club_admin from accessing super_admin users endpoint', async () => {
    const res = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${clubAdminToken}`);
    expect(res.status).toBe(403);
  });

  it('allows super_admin to list users', async () => {
    const res = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.users.length).toBeGreaterThanOrEqual(12);
  });

  it('forbids student from creating a club or campus announcement', async () => {
    const cRes = await request(app)
      .post('/api/clubs')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        name: 'Unauthorized Club',
        description: 'Should not be allowed to create.',
        category: 'Technology',
      });
    expect(cRes.status).toBe(403);

    const aRes = await request(app)
      .post('/api/announcements')
      .set('Authorization', `Bearer ${clubAdminToken}`)
      .send({
        title: 'Fake Campus Alert',
        content: 'Club admins cannot broadcast campus-wide announcements.',
        scope: 'campus',
        priority: 'urgent',
      });
    expect(aRes.status).toBe(403);
  });
});

describe('Clubs & Membership Workflows', () => {
  it('allows club_admin to submit a new club (pending) and super_admin to approve it', async () => {
    const createRes = await request(app)
      .post('/api/clubs')
      .set('Authorization', `Bearer ${clubAdminToken}`)
      .send({
        name: 'Data Visualization Guild',
        description: 'Hands-on storytelling with charts, maps, and interactive web dashboards.',
        category: 'Technology',
        location: 'Data Lab 204',
        meetingSchedule: 'Thursdays, 5:00 PM',
        requiresApproval: true,
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.club.status).toBe('pending');
    newClubId = createRes.body.club.id;

    const approveRes = await request(app)
      .patch(`/api/clubs/${newClubId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'active' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.club.status).toBe('active');
  });

  it('handles approval-required join request and club_admin approval', async () => {
    const joinRes = await request(app)
      .post(`/api/clubs/${newClubId}/join`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(joinRes.status).toBe(201);
    expect(joinRes.body.status).toBe('pending');

    // Duplicate request rejected
    const dupRes = await request(app)
      .post(`/api/clubs/${newClubId}/join`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(dupRes.status).toBe(409);

    const detailRes = await request(app)
      .get(`/api/clubs/${newClubId}`)
      .set('Authorization', `Bearer ${clubAdminToken}`);
    const pendingMember = detailRes.body.members.find((m: { status: string }) => m.status === 'pending');
    expect(pendingMember).toBeTruthy();

    const approveMember = await request(app)
      .patch(`/api/clubs/${newClubId}/members/${pendingMember.id}`)
      .set('Authorization', `Bearer ${clubAdminToken}`)
      .send({ status: 'approved' });
    expect(approveMember.status).toBe(200);
    expect(approveMember.body.membership.status).toBe('approved');
  });
});

describe('Events, Capacity Guards & Check-In', () => {
  it('validates event input and allows club_admin to create an event', async () => {
    const badDate = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${clubAdminToken}`)
      .send({
        clubId: newClubId,
        title: 'Broken Event',
        description: 'End time is before start time.',
        category: 'Workshop',
        location: 'Room 101',
        startTime: new Date(Date.now() + 86400000 * 5).toISOString(),
        endTime: new Date(Date.now() + 86400000 * 4).toISOString(),
        capacity: 1,
      });
    expect(badDate.status).toBe(400);

    const ok = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${clubAdminToken}`)
      .send({
        clubId: newClubId,
        title: 'Interactive Charts Lab',
        description: 'Build live React dashboards powered by real PostgreSQL queries.',
        category: 'Workshop',
        location: 'Data Lab 204',
        startTime: new Date(Date.now() + 86400000 * 5).toISOString(),
        endTime: new Date(Date.now() + 86400000 * 5 + 7200000).toISOString(),
        capacity: 1,
        status: 'published',
      });
    expect(ok.status).toBe(201);
    newEventId = ok.body.event.id;
  });

  it('registers student, enforces capacity=1 limit, and supports check-in + CSV export', async () => {
    const r = await request(app)
      .post(`/api/events/${newEventId}/register`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(r.status).toBe(201);
    expect(r.body.registration.ticketCode).toMatch(/^CC-/);
    newEventTicket = r.body.registration.ticketCode;
    regId = r.body.registration.id;

    // Duplicate registration
    const dup = await request(app)
      .post(`/api/events/${newEventId}/register`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(dup.status).toBe(409);

    // Second user should hit full capacity
    const full = await request(app)
      .post(`/api/events/${newEventId}/register`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(full.status).toBe(409);

    // Check-in attendee
    const checkIn = await request(app)
      .patch(`/api/events/${newEventId}/attendees/${regId}`)
      .set('Authorization', `Bearer ${clubAdminToken}`)
      .send({ status: 'attended' });
    expect(checkIn.status).toBe(200);
    expect(checkIn.body.attendee.status).toBe('attended');

    // Export CSV
    const csv = await request(app)
      .get(`/api/events/${newEventId}/attendees/export`)
      .set('Authorization', `Bearer ${clubAdminToken}`);
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain(newEventTicket);
  });
});

describe('Announcements, Notifications & Role Dashboards', () => {
  it('delivers notifications to club members when a club announcement is posted', async () => {
    const a = await request(app)
      .post('/api/announcements')
      .set('Authorization', `Bearer ${clubAdminToken}`)
      .send({
        title: 'Bring Your Laptop to Charts Lab',
        content: 'Please install Node 20+ before attending the Data Visualization Guild session.',
        priority: 'important',
        scope: 'club',
        clubId: newClubId,
        isPinned: true,
      });
    expect(a.status).toBe(201);

    const notifs = await request(app)
      .get('/api/notifications?unreadOnly=true')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(notifs.status).toBe(200);
    expect(notifs.body.notifications.some((n: { title: string }) => n.title.includes('Charts Lab'))).toBe(true);

    const readAll = await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(readAll.status).toBe(200);
    expect(readAll.body.unreadCount).toBe(0);
  });

  it('returns live database analytics for all three roles', async () => {
    const sDash = await request(app)
      .get('/api/analytics/dashboard')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(sDash.status).toBe(200);
    expect(sDash.body.role).toBe('student');
    expect(sDash.body.stats.attendedEvents).toBeGreaterThanOrEqual(1);
    expect(sDash.body.activityTrend).toHaveLength(6);

    const caDash = await request(app)
      .get('/api/analytics/dashboard')
      .set('Authorization', `Bearer ${clubAdminToken}`);
    expect(caDash.status).toBe(200);
    expect(caDash.body.role).toBe('club_admin');
    expect(caDash.body.stats.managedClubs).toBeGreaterThanOrEqual(1);

    const saDash = await request(app)
      .get('/api/analytics/dashboard')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(saDash.status).toBe(200);
    expect(saDash.body.role).toBe('super_admin');
    expect(saDash.body.stats.totalUsers).toBeGreaterThanOrEqual(13);
    expect(saDash.body.clubsByCategory.length).toBeGreaterThan(0);
  });
});
