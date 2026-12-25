# CampusConnect

A full-stack university clubs, events, announcements, notifications, and analytics platform built with **React**, **TypeScript**, **Tailwind CSS**, **Recharts**, **Node.js**, **Express**, and **PostgreSQL**.

## Key Features

- **Authentication & RBAC**: JWT authentication with `bcryptjs` password hashing and strict backend authorization for three roles:
  - **Student** — explore clubs & events, join/request club memberships, RSVP with digital ticket codes, track personal participation analytics, manage notifications & profile.
  - **Club Administrator** — manage assigned clubs, approve/reject/promote/remove members, create/edit/delete events, check in attendees, export attendee rosters as CSV, post club announcements.
  - **Super Administrator** — platform-wide analytics, audit/activity log, user management (create, change roles, suspend/activate), club governance (approve pending clubs, assign admins, archive/delete), campus-wide announcements.
- **PostgreSQL Schema & Migrations**: Normalized relational schema with foreign keys, `CHECK` constraints, unique constraints, indexes, and transactional event capacity enforcement (`FOR UPDATE`).
- **Automated Notifications**: Joining clubs, membership approvals, event RSVPs, cancellations, new events, and announcements automatically generate persistent in-app notifications.
- **Real Database Analytics**: Every KPI card and Recharts visualization queries live SQL aggregations from PostgreSQL (zero hardcoded dashboard statistics).
- **Validation & Security**: Zod request validation, parameterized SQL queries, `helmet` security headers, CORS protection, and auth endpoint rate limiting.

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, React Router v7, Recharts, Lucide Icons |
| Backend | Node.js, Express, TypeScript, Zod, JWT, bcryptjs, Helmet, CORS, Express Rate Limit |
| Database | PostgreSQL (`pg` driver) with optional embedded PostgreSQL (`@electric-sql/pglite` WASM) |
| Testing | Vitest, Supertest |

## Project Structure

```text
CampusConnect/
├── docker-compose.yml          # Local PostgreSQL 16 container
├── package.json                # Root workspace scripts
├── .env.example                # Environment template
├── README.md
├── server/
│   ├── package.json
│   ├── tsconfig.json
│   ├── vitest.config.ts
│   ├── src/
│   │   ├── app.ts              # Express app factory (security, routes, error handlers)
│   │   ├── config.ts           # Typed environment config
│   │   ├── index.ts            # Server bootstrap & graceful shutdown
│   │   ├── db/
│   │   │   ├── index.ts        # PostgreSQL pool + optional PGlite adapter
│   │   │   ├── migrate.ts      # Migration runner
│   │   │   ├── seed.ts         # Idempotent realistic campus demo seed
│   │   │   └── migrations/
│   │   │       └── 001_init.sql
│   │   ├── middleware/
│   │   │   ├── auth.ts         # JWT auth, role guards, club ownership checks
│   │   │   ├── validate.ts     # Zod request validation
│   │   │   └── errorHandler.ts # Consistent JSON & Postgres error handling
│   │   ├── routes/
│   │   │   ├── auth.ts         # Register, login, profile, password change
│   │   │   ├── clubs.ts        # Clubs CRUD, join/leave, membership management
│   │   │   ├── events.ts       # Events CRUD, RSVP transactions, check-in, CSV export
│   │   │   ├── announcements.ts# Campus & club announcements + fan-out notifications
│   │   │   ├── notifications.ts# Notification center & unread counters
│   │   │   ├── analytics.ts    # Live SQL role-based dashboard aggregations
│   │   │   └── users.ts        # Super admin user management
│   │   ├── services/
│   │   │   └── notifications.ts# Notification & activity log helpers
│   │   └── utils/
│   │       ├── errors.ts
│   │       └── helpers.ts
│   └── tests/
│       └── api.test.ts         # Automated end-to-end REST API & RBAC test suite
└── client/
    ├── package.json
    ├── vite.config.ts          # Dev server + /api proxy to port 5000
    ├── tailwind.config.js
    ├── index.html
    └── src/
        ├── App.tsx             # Routes & role-protected layouts
        ├── main.tsx
        ├── index.css           # Design tokens & utility classes
        ├── types/index.ts
        ├── lib/
        │   ├── api.ts          # Fetch client + CSV downloader
        │   └── format.ts       # Date, initials & role helpers
        ├── context/
        │   ├── AuthContext.tsx
        │   └── ToastContext.tsx
        ├── components/
        │   ├── Layout.tsx      # Responsive sidebar & top bar shell
        │   ├── ui.tsx          # Modal, StatCard, Badge, Avatar, Empty/Error states
        │   ├── ClubFormModal.tsx
        │   ├── EventFormModal.tsx
        │   └── AnnouncementFormModal.tsx
        └── pages/
            ├── LandingPage.tsx
            ├── LoginPage.tsx
            ├── RegisterPage.tsx
            ├── DashboardPage.tsx       # Student, Club Admin & Super Admin dashboards
            ├── ClubsPage.tsx
            ├── ClubDetailPage.tsx
            ├── EventsPage.tsx
            ├── EventDetailPage.tsx
            ├── MyRegistrationsPage.tsx
            ├── AnnouncementsPage.tsx
            ├── NotificationsPage.tsx
            ├── AnalyticsPage.tsx
            ├── AdminUsersPage.tsx
            ├── AdminClubsPage.tsx
            └── ProfilePage.tsx
```

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

#### Option A — Standard PostgreSQL (Recommended for production)

Start PostgreSQL 16 using Docker Compose (or point `DATABASE_URL` to your existing PostgreSQL server):

```bash
docker compose up -d
```

Ensure `.env` has:

```env
DB_DRIVER=postgres
DATABASE_URL=postgresql://campusconnect:campusconnect_dev_password@localhost:5432/campusconnect
```

Run migrations and seed demo data:

```bash
npm run db:setup
```

#### Option B — Zero-Install Local Embedded PostgreSQL

If PostgreSQL is not installed locally, set:

```env
DB_DRIVER=pglite
PGLITE_DATA_DIR=./data/pglite
```

PGlite runs real PostgreSQL compiled to WebAssembly, persists data in `./data/pglite`, and automatically executes migrations and demo seeding on startup in development.

### 3. Run the application

```bash
npm run dev
```

- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:5000/api
- **Health Check**: http://localhost:5000/api/health

### 4. Production Build

```bash
npm run build
npm start
```

### 5. Run Automated Tests

```bash
npm test
```

## Demo Credentials

All seeded demo accounts use password: **`Campus@123`**

| Role | Name | Email |
| --- | --- | --- |
| Super Admin | Dr. Elena Vance | `admin@campusconnect.edu` |
| Club Admin (Tech & Robotics) | Marcus Chen | `clubadmin@campusconnect.edu` |
| Club Admin (Arts & Music) | Clara Morales | `arts.admin@campusconnect.edu` |
| Club Admin (Sports & Green) | Jordan Brooks | `sports.admin@campusconnect.edu` |
| Student | Maya Patel | `student@campusconnect.edu` |
| Student | Liam O'Connor | `liam.oconnor@campusconnect.edu` |
| Student | Priya Nair | `priya.nair@campusconnect.edu` |

## Security Notes

- Always replace `JWT_SECRET` in `.env` with a strong random secret (24+ characters) in production.
- Public registration (`POST /api/auth/register`) always assigns the `student` role regardless of request payload.
- Club administrative endpoints verify resource ownership (`clubs.admin_id` or approved `officer` membership) unless the caller is a `super_admin`.
