import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { initDatabase, query, closeDatabase, getActiveDriver } from './index.js';
import { runMigrations } from './migrate.js';

function daysFromNow(days: number, hour = 17, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function daysAgo(days: number, hour = 14): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

function ticket(code: string): string {
  return `CC-${code}`;
}

export async function seedDatabase(options?: { force?: boolean }): Promise<{ skipped: boolean }> {
  const existing = await query<{ count: string }>('SELECT COUNT(*)::text AS count FROM users');
  if (!options?.force && Number(existing.rows[0]?.count || 0) > 0) {
    return { skipped: true };
  }

  const demoPass = await bcrypt.hash('Campus@123', 10);

  // Deterministic UUIDs make re-seeding clean and idempotent
  const ids = {
    superAdmin: '11111111-1111-4111-8111-111111111101',
    adminTech: '11111111-1111-4111-8111-111111111102',
    adminArts: '11111111-1111-4111-8111-111111111103',
    adminSports: '11111111-1111-4111-8111-111111111104',
    studentMaya: '22222222-2222-4222-8222-222222222201',
    studentLiam: '22222222-2222-4222-8222-222222222202',
    studentPriya: '22222222-2222-4222-8222-222222222203',
    studentNoah: '22222222-2222-4222-8222-222222222204',
    studentSofia: '22222222-2222-4222-8222-222222222205',
    studentEthan: '22222222-2222-4222-8222-222222222206',
    studentZoe: '22222222-2222-4222-8222-222222222207',
    studentArjun: '22222222-2222-4222-8222-222222222208',
    clubCs: '33333333-3333-4333-8333-333333333301',
    clubRobotics: '33333333-3333-4333-8333-333333333302',
    clubPhoto: '33333333-3333-4333-8333-333333333303',
    clubMusic: '33333333-3333-4333-8333-333333333304',
    clubAthletics: '33333333-3333-4333-8333-333333333305',
    clubGreen: '33333333-3333-4333-8333-333333333306',
    clubDebate: '33333333-3333-4333-8333-333333333307',
  };

  const users = [
    {
      id: ids.superAdmin,
      email: 'admin@campusconnect.edu',
      name: 'Dr. Elena Vance',
      role: 'super_admin',
      dept: 'Student Affairs Office',
      year: null,
      bio: 'Dean of Student Engagement overseeing campus organizations, leadership programs, and annual festivals.',
      color: '#4338CA',
      created: daysAgo(180),
    },
    {
      id: ids.adminTech,
      email: 'clubadmin@campusconnect.edu',
      name: 'Marcus Chen',
      role: 'club_admin',
      dept: 'Computer Science',
      year: 2026,
      bio: 'President of the ACM & Coding Collective and workshop coordinator for Robotics Lab.',
      color: '#0D9488',
      created: daysAgo(160),
    },
    {
      id: ids.adminArts,
      email: 'arts.admin@campusconnect.edu',
      name: 'Clara Morales',
      role: 'club_admin',
      dept: 'Visual Arts & Media',
      year: 2026,
      bio: 'Curator for Campus Lens Photography and Acoustic Sessions director.',
      color: '#DB2777',
      created: daysAgo(155),
    },
    {
      id: ids.adminSports,
      email: 'sports.admin@campusconnect.edu',
      name: 'Jordan Brooks',
      role: 'club_admin',
      dept: 'Kinesiology',
      year: 2027,
      bio: 'Trail & Athletics captain organizing intramural leagues and sunrise runs.',
      color: '#EA580C',
      created: daysAgo(150),
    },
    {
      id: ids.studentMaya,
      email: 'student@campusconnect.edu',
      name: 'Maya Patel',
      role: 'student',
      dept: 'Data Science',
      year: 2027,
      bio: 'Sophomore passionate about machine learning, campus photography, and community volunteering.',
      color: '#7C3AED',
      created: daysAgo(140),
    },
    {
      id: ids.studentLiam,
      email: 'liam.oconnor@campusconnect.edu',
      name: "Liam O'Connor",
      role: 'student',
      dept: 'Mechanical Engineering',
      year: 2026,
      bio: 'Hardware tinkerer building autonomous rovers and competing in endurance runs.',
      color: '#2563EB',
      created: daysAgo(130),
    },
    {
      id: ids.studentPriya,
      email: 'priya.nair@campusconnect.edu',
      name: 'Priya Nair',
      role: 'student',
      dept: 'Computer Science',
      year: 2028,
      bio: 'Full-stack learner, hackathon finalist, and avid acoustic guitarist.',
      color: '#059669',
      created: daysAgo(120),
    },
    {
      id: ids.studentNoah,
      email: 'noah.kim@campusconnect.edu',
      name: 'Noah Kim',
      role: 'student',
      dept: 'Environmental Science',
      year: 2027,
      bio: 'Advocating for zero-waste campus dining and urban tree canopy initiatives.',
      color: '#16A34A',
      created: daysAgo(110),
    },
    {
      id: ids.studentSofia,
      email: 'sofia.rossi@campusconnect.edu',
      name: 'Sofia Rossi',
      role: 'student',
      dept: 'Architecture',
      year: 2026,
      bio: 'Film photographer documenting campus architecture and lighting studies.',
      color: '#E11D48',
      created: daysAgo(95),
    },
    {
      id: ids.studentEthan,
      email: 'ethan.wright@campusconnect.edu',
      name: 'Ethan Wright',
      role: 'student',
      dept: 'Economics',
      year: 2028,
      bio: 'Interested in fintech, debate tournaments, and intramural soccer.',
      color: '#D97706',
      created: daysAgo(80),
    },
    {
      id: ids.studentZoe,
      email: 'zoe.park@campusconnect.edu',
      name: 'Zoe Park',
      role: 'student',
      dept: 'Biology',
      year: 2027,
      bio: 'Pre-med student balancing lab research with choir and outdoor trail hikes.',
      color: '#9333EA',
      created: daysAgo(60),
    },
    {
      id: ids.studentArjun,
      email: 'arjun.mehta@campusconnect.edu',
      name: 'Arjun Mehta',
      role: 'student',
      dept: 'Electrical Engineering',
      year: 2026,
      bio: 'Embedded systems enthusiast helping run PCB design bootcamps.',
      color: '#0284C7',
      created: daysAgo(45),
    },
  ];

  for (const u of users) {
    await query(
      `INSERT INTO users (id, email, password_hash, full_name, role, department, graduation_year, bio, avatar_color, is_active, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,$10,$10)
       ON CONFLICT (email) DO NOTHING`,
      [u.id, u.email, demoPass, u.name, u.role, u.dept, u.year, u.bio, u.color, u.created]
    );
  }

  const clubs = [
    {
      id: ids.clubCs,
      name: 'ACM Coding Collective',
      slug: 'acm-coding-collective',
      desc: 'Weekly coding workshops, system design study groups, open-source sprints, and flagship campus hackathons for builders of every experience level.',
      category: 'Technology',
      location: 'Engineering Hall 304',
      schedule: 'Wednesdays, 6:00 PM',
      email: 'acm@campusconnect.edu',
      color: '#4338CA',
      approval: false,
      status: 'active',
      adminId: ids.adminTech,
    },
    {
      id: ids.clubRobotics,
      name: 'Autonomous Robotics Lab',
      slug: 'autonomous-robotics-lab',
      desc: 'Hands-on mechanical, PCB, and ROS2 software teams designing drones, quadrupeds, and competition rovers throughout the academic year.',
      category: 'Technology',
      location: 'Innovation Hub B12',
      schedule: 'Fridays, 4:30 PM',
      email: 'robotics@campusconnect.edu',
      color: '#0D9488',
      approval: true,
      status: 'active',
      adminId: ids.adminTech,
    },
    {
      id: ids.clubPhoto,
      name: 'Campus Lens Photography',
      slug: 'campus-lens-photography',
      desc: 'Student collective exploring portrait, street, and darkroom analog photography through golden-hour photowalks and semester gallery exhibitions.',
      category: 'Arts & Culture',
      location: 'Fine Arts Studio 210',
      schedule: 'Tuesdays, 5:30 PM',
      email: 'lens@campusconnect.edu',
      color: '#DB2777',
      approval: false,
      status: 'active',
      adminId: ids.adminArts,
    },
    {
      id: ids.clubMusic,
      name: 'Acoustic Sessions Collective',
      slug: 'acoustic-sessions-collective',
      desc: 'Open-mic nights, songwriting circles, studio jam sessions, and charity concerts uniting vocalists, instrumentalists, and sound engineers.',
      category: 'Arts & Culture',
      location: 'Student Union Atrium',
      schedule: 'Thursdays, 7:00 PM',
      email: 'acoustic@campusconnect.edu',
      color: '#7C3AED',
      approval: false,
      status: 'active',
      adminId: ids.adminArts,
    },
    {
      id: ids.clubAthletics,
      name: 'Trail & Athletics Union',
      slug: 'trail-athletics-union',
      desc: 'Inclusive running club, weekend hiking expeditions, intramural leagues, and wellness recovery workshops open to all pace levels.',
      category: 'Sports & Wellness',
      location: 'West Fieldhouse Plaza',
      schedule: 'Mon & Sat, 7:00 AM',
      email: 'athletics@campusconnect.edu',
      color: '#EA580C',
      approval: false,
      status: 'active',
      adminId: ids.adminSports,
    },
    {
      id: ids.clubGreen,
      name: 'Green Campus Initiative',
      slug: 'green-campus-initiative',
      desc: 'Student-led sustainability organization running campus gardens, e-waste drives, climate policy panels, and zero-waste event consulting.',
      category: 'Service & Sustainability',
      location: 'Commons Room 118',
      schedule: 'Sundays, 3:00 PM',
      email: 'green@campusconnect.edu',
      color: '#16A34A',
      approval: false,
      status: 'active',
      adminId: ids.adminSports,
    },
    {
      id: ids.clubDebate,
      name: 'Parliamentary Debate Society',
      slug: 'parliamentary-debate-society',
      desc: 'Competitive British Parliamentary debate training, public speaking clinics, and inter-university tournament travel across the region.',
      category: 'Academic',
      location: 'Humanities Hall 202',
      schedule: 'Mondays, 6:30 PM',
      email: 'debate@campusconnect.edu',
      color: '#2563EB',
      approval: true,
      status: 'pending',
      adminId: ids.adminTech,
    },
  ];

  for (const c of clubs) {
    await query(
      `INSERT INTO clubs (id, name, slug, description, category, location, meeting_schedule, contact_email, logo_color, requires_approval, status, admin_id, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13)
       ON CONFLICT (slug) DO NOTHING`,
      [
        c.id,
        c.name,
        c.slug,
        c.desc,
        c.category,
        c.location,
        c.schedule,
        c.email,
        c.color,
        c.approval,
        c.status,
        c.adminId,
        daysAgo(140),
      ]
    );
  }

  // Memberships
  const memberships: Array<[string, string, 'member' | 'officer', 'pending' | 'approved' | 'rejected', number]> = [
    [ids.clubCs, ids.adminTech, 'officer', 'approved', 140],
    [ids.clubCs, ids.studentMaya, 'member', 'approved', 110],
    [ids.clubCs, ids.studentLiam, 'officer', 'approved', 100],
    [ids.clubCs, ids.studentPriya, 'member', 'approved', 90],
    [ids.clubCs, ids.studentArjun, 'member', 'approved', 40],
    [ids.clubCs, ids.studentEthan, 'member', 'approved', 35],

    [ids.clubRobotics, ids.adminTech, 'officer', 'approved', 135],
    [ids.clubRobotics, ids.studentLiam, 'officer', 'approved', 95],
    [ids.clubRobotics, ids.studentArjun, 'member', 'approved', 38],
    [ids.clubRobotics, ids.studentMaya, 'member', 'pending', 3],
    [ids.clubRobotics, ids.studentPriya, 'member', 'pending', 2],

    [ids.clubPhoto, ids.adminArts, 'officer', 'approved', 130],
    [ids.clubPhoto, ids.studentMaya, 'member', 'approved', 85],
    [ids.clubPhoto, ids.studentSofia, 'officer', 'approved', 80],
    [ids.clubPhoto, ids.studentZoe, 'member', 'approved', 50],

    [ids.clubMusic, ids.adminArts, 'officer', 'approved', 125],
    [ids.clubMusic, ids.studentPriya, 'member', 'approved', 70],
    [ids.clubMusic, ids.studentZoe, 'member', 'approved', 48],
    [ids.clubMusic, ids.studentNoah, 'member', 'approved', 42],

    [ids.clubAthletics, ids.adminSports, 'officer', 'approved', 120],
    [ids.clubAthletics, ids.studentLiam, 'member', 'approved', 75],
    [ids.clubAthletics, ids.studentEthan, 'member', 'approved', 62],
    [ids.clubAthletics, ids.studentZoe, 'member', 'approved', 45],
    [ids.clubAthletics, ids.studentMaya, 'member', 'approved', 28],

    [ids.clubGreen, ids.adminSports, 'officer', 'approved', 115],
    [ids.clubGreen, ids.studentNoah, 'officer', 'approved', 92],
    [ids.clubGreen, ids.studentSofia, 'member', 'approved', 55],
    [ids.clubGreen, ids.studentMaya, 'member', 'approved', 25],

    [ids.clubDebate, ids.adminTech, 'officer', 'approved', 20],
    [ids.clubDebate, ids.studentEthan, 'member', 'pending', 1],
  ];

  for (const [clubId, userId, role, status, ago] of memberships) {
    await query(
      `INSERT INTO club_memberships (id, club_id, user_id, role, status, joined_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$6)
       ON CONFLICT (club_id, user_id) DO NOTHING`,
      [crypto.randomUUID(), clubId, userId, role, status, daysAgo(ago)]
    );
  }

  // Events (mix of past completed events and upcoming published events)
  const eventIds = {
    hackathon: '44444444-4444-4444-8444-444444444401',
    aiWorkshop: '44444444-4444-4444-8444-444444444402',
    roverDemo: '44444444-4444-4444-8444-444444444403',
    photowalk: '44444444-4444-4444-8444-444444444404',
    openMic: '44444444-4444-4444-8444-444444444405',
    sunriseRun: '44444444-4444-4444-8444-444444444406',
    zeroWaste: '44444444-4444-4444-8444-444444444407',
    pcbBootcamp: '44444444-4444-4444-8444-444444444408',
    pastGit: '44444444-4444-4444-8444-444444444409',
    pastGallery: '44444444-4444-4444-8444-444444444410',
    pastTrail: '44444444-4444-4444-8444-444444444411',
    pastAcoustic: '44444444-4444-4444-8444-444444444412',
    draftExpo: '44444444-4444-4444-8444-444444444413',
  };

  const events = [
    {
      id: eventIds.hackathon,
      clubId: ids.clubCs,
      title: 'Winter Campus Hackathon 2027',
      desc: 'A 24-hour product sprint focused on campus sustainability, accessibility, and AI-powered study tools. Meals, mentorship, and prizes provided for top five teams.',
      category: 'Hackathon',
      location: 'Engineering Atrium',
      start: daysFromNow(14, 9, 0),
      end: daysFromNow(15, 11, 0),
      cap: 120,
      deadline: daysFromNow(12, 23, 59),
      status: 'published',
      featured: true,
      by: ids.adminTech,
    },
    {
      id: eventIds.aiWorkshop,
      clubId: ids.clubCs,
      title: 'Applied TypeScript & PostgreSQL Workshop',
      desc: 'Build a production-style REST API from scratch using TypeScript, Zod validation, relational schema design, and indexing best practices. Bring your laptop!',
      category: 'Workshop',
      location: 'Engineering Hall 304',
      start: daysFromNow(5, 18, 0),
      end: daysFromNow(5, 20, 0),
      cap: 45,
      deadline: daysFromNow(5, 12, 0),
      status: 'published',
      featured: true,
      by: ids.adminTech,
    },
    {
      id: eventIds.roverDemo,
      clubId: ids.clubRobotics,
      title: 'Autonomous Rover Live Field Test',
      desc: 'Watch our competition rover navigate an outdoor obstacle course using LiDAR SLAM and vision-based path planning. Q&A with hardware and firmware leads afterward.',
      category: 'Showcase',
      location: 'Innovation Courtyard',
      start: daysFromNow(8, 15, 0),
      end: daysFromNow(8, 17, 30),
      cap: 60,
      deadline: daysFromNow(8, 12, 0),
      status: 'published',
      featured: false,
      by: ids.adminTech,
    },
    {
      id: eventIds.pcbBootcamp,
      clubId: ids.clubRobotics,
      title: 'Intro to KiCad & PCB Soldering',
      desc: 'Design a custom LED badge schematic, route your board in KiCad, and practice surface-mount soldering techniques with guidance from senior engineers.',
      category: 'Workshop',
      location: 'Innovation Hub B12',
      start: daysFromNow(19, 16, 0),
      end: daysFromNow(19, 19, 0),
      cap: 20,
      deadline: daysFromNow(17, 20, 0),
      status: 'published',
      featured: false,
      by: ids.adminTech,
    },
    {
      id: eventIds.photowalk,
      clubId: ids.clubPhoto,
      title: 'Golden Hour Architecture Photowalk',
      desc: 'A guided 90-minute walk around the historic quad and modern glass conservatory. Smartphones, DSLRs, and 35mm film cameras are all welcome.',
      category: 'Social',
      location: 'Main Quad Fountain',
      start: daysFromNow(4, 16, 30),
      end: daysFromNow(4, 18, 15),
      cap: 30,
      deadline: daysFromNow(4, 14, 0),
      status: 'published',
      featured: true,
      by: ids.adminArts,
    },
    {
      id: eventIds.openMic,
      clubId: ids.clubMusic,
      title: 'Winter Acoustic Open Mic Night',
      desc: 'Warm lights, live acoustic sets, hot cider, and spoken-word performances. Sign-up slots open at the door 30 minutes prior to showtime.',
      category: 'Performance',
      location: 'Student Union Atrium',
      start: daysFromNow(9, 19, 0),
      end: daysFromNow(9, 21, 30),
      cap: 80,
      deadline: daysFromNow(9, 17, 0),
      status: 'published',
      featured: false,
      by: ids.adminArts,
    },
    {
      id: eventIds.sunriseRun,
      clubId: ids.clubAthletics,
      title: 'Lakeside 5K Community Fun Run',
      desc: 'All-paces friendly morning 5K around Campus Lake with warm-up stretches, pacers, and post-run bagels with the Trail & Athletics Union.',
      category: 'Sports',
      location: 'West Fieldhouse Plaza',
      start: daysFromNow(6, 7, 30),
      end: daysFromNow(6, 9, 0),
      cap: 75,
      deadline: daysFromNow(5, 22, 0),
      status: 'published',
      featured: false,
      by: ids.adminSports,
    },
    {
      id: eventIds.zeroWaste,
      clubId: ids.clubGreen,
      title: 'Campus Zero-Waste Repair Cafe',
      desc: 'Bring broken headphones, torn jackets, or wobbly desk lamps and learn how to repair them with student volunteers instead of sending them to landfill.',
      category: 'Community',
      location: 'Commons Room 118',
      start: daysFromNow(11, 13, 0),
      end: daysFromNow(11, 16, 0),
      cap: 40,
      deadline: daysFromNow(11, 10, 0),
      status: 'published',
      featured: false,
      by: ids.adminSports,
    },
    {
      id: eventIds.pastGit,
      clubId: ids.clubCs,
      title: 'Git, Pull Requests & Open Source Night',
      desc: 'Hands-on session helping first-year students submit their first real pull request and learn collaborative Git workflows.',
      category: 'Workshop',
      location: 'Engineering Hall 304',
      start: daysAgo(72, 18),
      end: daysAgo(72, 20),
      cap: 50,
      deadline: daysAgo(73, 20),
      status: 'completed',
      featured: false,
      by: ids.adminTech,
    },
    {
      id: eventIds.pastGallery,
      clubId: ids.clubPhoto,
      title: 'Autumn Darkroom Gallery Exhibition',
      desc: 'Showcase of 40 student-printed monochrome portraits and landscape studies from the fall semester.',
      category: 'Showcase',
      location: 'Fine Arts Studio 210',
      start: daysAgo(45, 17),
      end: daysAgo(45, 20),
      cap: 65,
      deadline: daysAgo(46, 20),
      status: 'completed',
      featured: false,
      by: ids.adminArts,
    },
    {
      id: eventIds.pastTrail,
      clubId: ids.clubAthletics,
      title: 'Ridge Trail Half-Day Summit Hike',
      desc: 'Guided scenic hike along the East Ridge loop with picnic lunch and wildlife photography stops.',
      category: 'Sports',
      location: 'North Gate Shuttle Stop',
      start: daysAgo(28, 8),
      end: daysAgo(28, 13),
      cap: 35,
      deadline: daysAgo(30, 20),
      status: 'completed',
      featured: false,
      by: ids.adminSports,
    },
    {
      id: eventIds.pastAcoustic,
      clubId: ids.clubMusic,
      title: 'Fireside Charity Concert',
      desc: 'An evening of student ensembles raising funds for local community music scholarships.',
      category: 'Performance',
      location: 'Student Union Atrium',
      start: daysAgo(12, 19),
      end: daysAgo(12, 21),
      cap: 90,
      deadline: daysAgo(13, 20),
      status: 'completed',
      featured: false,
      by: ids.adminArts,
    },
    {
      id: eventIds.draftExpo,
      clubId: ids.clubCs,
      title: 'Spring Career & Startup Mixer',
      desc: 'Connect with engineering alumni and early-stage founders for portfolio reviews and summer internship discussions.',
      category: 'Networking',
      location: 'Grand Ballroom',
      start: daysFromNow(35, 17, 0),
      end: daysFromNow(35, 19, 30),
      cap: 150,
      deadline: daysFromNow(33, 23, 59),
      status: 'draft',
      featured: false,
      by: ids.adminTech,
    },
  ];

  for (const e of events) {
    await query(
      `INSERT INTO events (id, club_id, title, description, category, location, start_time, end_time, capacity, registration_deadline, status, is_featured, created_by, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$14)
       ON CONFLICT (id) DO NOTHING`,
      [
        e.id,
        e.clubId,
        e.title,
        e.desc,
        e.category,
        e.location,
        e.start,
        e.end,
        e.cap,
        e.deadline,
        e.status,
        e.featured,
        e.by,
        daysAgo(14),
      ]
    );
  }

  // Event Registrations with realistic historical timestamps for analytics charts
  const regs: Array<[string, string, 'registered' | 'attended' | 'cancelled' | 'no_show', string, number]> = [
    // Upcoming
    [eventIds.hackathon, ids.studentMaya, 'registered', ticket('HACK101'), 5],
    [eventIds.hackathon, ids.studentLiam, 'registered', ticket('HACK102'), 4],
    [eventIds.hackathon, ids.studentPriya, 'registered', ticket('HACK103'), 4],
    [eventIds.hackathon, ids.studentArjun, 'registered', ticket('HACK104'), 3],
    [eventIds.hackathon, ids.studentEthan, 'registered', ticket('HACK105'), 2],
    [eventIds.aiWorkshop, ids.studentMaya, 'registered', ticket('AIW201'), 3],
    [eventIds.aiWorkshop, ids.studentPriya, 'registered', ticket('AIW202'), 2],
    [eventIds.aiWorkshop, ids.studentNoah, 'registered', ticket('AIW203'), 2],
    [eventIds.aiWorkshop, ids.studentArjun, 'registered', ticket('AIW204'), 1],
    [eventIds.roverDemo, ids.studentLiam, 'registered', ticket('ROV301'), 4],
    [eventIds.roverDemo, ids.studentArjun, 'registered', ticket('ROV302'), 3],
    [eventIds.photowalk, ids.studentMaya, 'registered', ticket('PHO401'), 2],
    [eventIds.photowalk, ids.studentSofia, 'registered', ticket('PHO402'), 2],
    [eventIds.photowalk, ids.studentZoe, 'registered', ticket('PHO403'), 1],
    [eventIds.openMic, ids.studentPriya, 'registered', ticket('MIC501'), 3],
    [eventIds.openMic, ids.studentZoe, 'registered', ticket('MIC502'), 2],
    [eventIds.openMic, ids.studentNoah, 'registered', ticket('MIC503'), 1],
    [eventIds.sunriseRun, ids.studentLiam, 'registered', ticket('RUN601'), 3],
    [eventIds.sunriseRun, ids.studentEthan, 'registered', ticket('RUN602'), 2],
    [eventIds.zeroWaste, ids.studentNoah, 'registered', ticket('ZWR701'), 3],
    [eventIds.zeroWaste, ids.studentSofia, 'registered', ticket('ZWR702'), 2],
    [eventIds.pcbBootcamp, ids.studentArjun, 'registered', ticket('PCB801'), 2],

    // Past completed (multi-month spread for smooth analytics area chart)
    [eventIds.pastGit, ids.studentMaya, 'attended', ticket('GIT901'), 78],
    [eventIds.pastGit, ids.studentLiam, 'attended', ticket('GIT902'), 77],
    [eventIds.pastGit, ids.studentPriya, 'attended', ticket('GIT903'), 76],
    [eventIds.pastGit, ids.studentArjun, 'no_show', ticket('GIT904'), 75],
    [eventIds.pastGit, ids.studentEthan, 'attended', ticket('GIT905'), 74],

    [eventIds.pastGallery, ids.studentMaya, 'attended', ticket('GAL911'), 50],
    [eventIds.pastGallery, ids.studentSofia, 'attended', ticket('GAL912'), 49],
    [eventIds.pastGallery, ids.studentZoe, 'attended', ticket('GAL913'), 48],
    [eventIds.pastGallery, ids.studentNoah, 'attended', ticket('GAL914'), 47],
    [eventIds.pastGallery, ids.studentEthan, 'cancelled', ticket('GAL915'), 46],

    [eventIds.pastTrail, ids.studentLiam, 'attended', ticket('TRL921'), 34],
    [eventIds.pastTrail, ids.studentMaya, 'attended', ticket('TRL922'), 33],
    [eventIds.pastTrail, ids.studentZoe, 'attended', ticket('TRL923'), 32],
    [eventIds.pastTrail, ids.studentEthan, 'no_show', ticket('TRL924'), 31],
    [eventIds.pastTrail, ids.studentSofia, 'attended', ticket('TRL925'), 30],

    [eventIds.pastAcoustic, ids.studentPriya, 'attended', ticket('ACO931'), 18],
    [eventIds.pastAcoustic, ids.studentZoe, 'attended', ticket('ACO932'), 17],
    [eventIds.pastAcoustic, ids.studentNoah, 'attended', ticket('ACO933'), 16],
    [eventIds.pastAcoustic, ids.studentMaya, 'attended', ticket('ACO934'), 15],
    [eventIds.pastAcoustic, ids.studentSofia, 'attended', ticket('ACO935'), 14],
    [eventIds.pastAcoustic, ids.studentLiam, 'attended', ticket('ACO936'), 13],
  ];

  for (const [eventId, userId, status, ticketCode, ago] of regs) {
    const regAt = daysAgo(ago);
    const checkedInAt = status === 'attended' ? daysAgo(Math.max(1, ago - 1)) : null;
    await query(
      `INSERT INTO event_registrations (id, event_id, user_id, status, ticket_code, registered_at, checked_in_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (event_id, user_id) DO NOTHING`,
      [crypto.randomUUID(), eventId, userId, status, ticketCode, regAt, checkedInAt]
    );
  }

  // Announcements
  const announcements = [
    {
      id: '55555555-5555-4555-8555-555555555501',
      title: 'Welcome to the Winter Involvement Fair & Club Registration',
      content:
        'Student organizations are now welcoming new members for the winter semester. Explore over half a dozen active clubs, RSVP to workshops early, and bring your digital CampusConnect ticket code for faster check-in at the door.',
      priority: 'important',
      scope: 'campus',
      clubId: null,
      authorId: ids.superAdmin,
      pinned: true,
      ago: 6,
    },
    {
      id: '55555555-5555-4555-8555-555555555502',
      title: 'Student Union Extended Evening Study Hours',
      content:
        'Starting next Monday, the Student Union Atrium and Commons study rooms will remain open until midnight Monday through Thursday to support hackathon teams and project groups.',
      priority: 'normal',
      scope: 'campus',
      clubId: null,
      authorId: ids.superAdmin,
      pinned: false,
      ago: 3,
    },
    {
      id: '55555555-5555-4555-8555-555555555503',
      title: 'Hackathon Team Formation & Mentor Office Hours',
      content:
        'Still looking for teammates for Winter Campus Hackathon 2027? Join us in Engineering Hall 304 immediately after Wednesday’s TypeScript & PostgreSQL workshop for lightning pitches and team matching.',
      priority: 'important',
      scope: 'club',
      clubId: ids.clubCs,
      authorId: ids.adminTech,
      pinned: true,
      ago: 2,
    },
    {
      id: '55555555-5555-4555-8555-555555555504',
      title: 'Safety Briefing Required Before Rover Field Test',
      content:
        'All Robotics Lab members assisting with the Autonomous Rover Live Field Test must wear closed-toe shoes and arrive 20 minutes early for the battery safety briefing.',
      priority: 'urgent',
      scope: 'club',
      clubId: ids.clubRobotics,
      authorId: ids.adminTech,
      pinned: false,
      ago: 1,
    },
    {
      id: '55555555-5555-4555-8555-555555555505',
      title: 'Darkroom Film Loaners Available for Photowalk',
      content:
        'Campus Lens has six loaner 35mm cameras reserved for this week’s Golden Hour Architecture Photowalk. Message Clara or stop by Studio 210 before Thursday afternoon to check one out.',
      priority: 'normal',
      scope: 'club',
      clubId: ids.clubPhoto,
      authorId: ids.adminArts,
      pinned: false,
      ago: 2,
    },
  ];

  for (const a of announcements) {
    await query(
      `INSERT INTO announcements (id, title, content, priority, scope, club_id, author_id, is_pinned, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)
       ON CONFLICT (id) DO NOTHING`,
      [a.id, a.title, a.content, a.priority, a.scope, a.clubId, a.authorId, a.pinned, daysAgo(a.ago)]
    );
  }

  // Notifications
  const notifications = [
    {
      userId: ids.studentMaya,
      title: 'Upcoming: Golden Hour Architecture Photowalk',
      message: 'Your registered event starts in 4 days at Main Quad Fountain. Ticket: CC-PHO401.',
      type: 'event',
      link: `/events/${eventIds.photowalk}`,
      isRead: false,
      ago: 1,
    },
    {
      userId: ids.studentMaya,
      title: 'New Announcement: Hackathon Team Formation',
      message: 'ACM Coding Collective posted a pinned announcement about mentor office hours.',
      type: 'announcement',
      link: '/announcements',
      isRead: false,
      ago: 2,
    },
    {
      userId: ids.studentMaya,
      title: 'Membership Request Pending',
      message: 'Your request to join Autonomous Robotics Lab is awaiting review by the club admin.',
      type: 'club',
      link: `/clubs/${ids.clubRobotics}`,
      isRead: true,
      ago: 3,
    },
    {
      userId: ids.adminTech,
      title: '2 Pending Membership Requests',
      message: 'Maya Patel and Priya Nair requested to join Autonomous Robotics Lab.',
      type: 'club',
      link: `/clubs/${ids.clubRobotics}`,
      isRead: false,
      ago: 1,
    },
    {
      userId: ids.adminTech,
      title: 'Workshop Filling Up',
      message: 'Applied TypeScript & PostgreSQL Workshop now has active student registrations.',
      type: 'registration',
      link: `/events/${eventIds.aiWorkshop}`,
      isRead: false,
      ago: 2,
    },
    {
      userId: ids.superAdmin,
      title: 'New Club Awaiting Approval',
      message: 'Parliamentary Debate Society is pending super administrator review.',
      type: 'club',
      link: '/admin/clubs',
      isRead: false,
      ago: 2,
    },
    {
      userId: ids.superAdmin,
      title: 'Campus Announcement Published',
      message: 'Winter Involvement Fair notice was delivered to active students and admins.',
      type: 'announcement',
      link: '/announcements',
      isRead: true,
      ago: 6,
    },
  ];

  for (const n of notifications) {
    await query(
      `INSERT INTO notifications (id, user_id, title, message, type, link_url, is_read, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [crypto.randomUUID(), n.userId, n.title, n.message, n.type, n.link, n.isRead, daysAgo(n.ago)]
    );
  }

  // Activity Logs
  const logs = [
    [ids.superAdmin, 'club.created', 'club', ids.clubDebate, 'Submitted Parliamentary Debate Society for approval', 20],
    [ids.superAdmin, 'announcement.created', 'announcement', '55555555-5555-4555-8555-555555555501', 'Published campus announcement: Welcome to the Winter Involvement Fair', 6],
    [ids.adminTech, 'event.created', 'event', eventIds.hackathon, 'Published Winter Campus Hackathon 2027', 5],
    [ids.adminArts, 'event.created', 'event', eventIds.photowalk, 'Published Golden Hour Architecture Photowalk', 4],
    [ids.studentMaya, 'event.registered', 'event', eventIds.aiWorkshop, 'Maya Patel registered for Applied TypeScript & PostgreSQL Workshop', 3],
    [ids.studentMaya, 'club.requested', 'club', ids.clubRobotics, 'Maya Patel requested membership in Autonomous Robotics Lab', 3],
    [ids.adminTech, 'announcement.created', 'announcement', '55555555-5555-4555-8555-555555555504', 'Posted urgent safety briefing for Rover Field Test', 1],
  ] as const;

  for (const [actorId, action, entityType, entityId, summary, ago] of logs) {
    await query(
      `INSERT INTO activity_logs (id, actor_id, action, entity_type, entity_id, summary, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [crypto.randomUUID(), actorId, action, entityType, entityId, summary, daysAgo(ago)]
    );
  }

  return { skipped: false };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  (async () => {
    try {
      await initDatabase();
      await runMigrations();
      const result = await seedDatabase();
      console.log(
        `[seed] Driver=${getActiveDriver()} | ${result.skipped ? 'Database already seeded (skipped).' : 'Seeded CampusConnect demo data successfully.'}`
      );
      await closeDatabase();
    } catch (err) {
      console.error('[seed] Failed to seed database:', err);
      process.exit(1);
    }
  })();
}
