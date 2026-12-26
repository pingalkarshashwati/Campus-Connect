# CampusConnect

**One platform. Everything happening on campus.**

CampusConnect is a full-stack university management platform designed to bring students, clubs, and campus administrators together.

From discovering university clubs and joining communities to organizing events, managing memberships, and tracking campus activities, CampusConnect brings everything into one place.

The idea behind this project was to build more than a basic CRUD application. I wanted to create a platform with multiple user roles, real database-driven analytics, automated notifications, and proper backend authorization.
## Screenshots

Here are a few screenshots showcasing the different sections of CampusConnect.

### Landing Page
<img width="1917" height="1197" alt="Screenshot 2026-12-26 152206" src="https://github.com/user-attachments/assets/3e829f15-014d-4c86-b021-f2f7529b4b40" />
<img width="1891" height="1198" alt="Screenshot 2026-12-26 152216" src="https://github.com/user-attachments/assets/95cca93b-52e0-4034-8b20-b3f09d7582b5" />
<img width="1917" height="1198" alt="Screenshot 2026-12-26 152234" src="https://github.com/user-attachments/assets/e3dd4dc7-6d75-4dc0-8451-fa4e391a737d" />
<img width="1917" height="1198" alt="Screenshot 2026-12-26 152243" src="https://github.com/user-attachments/assets/2b7d246f-8984-4b00-b65f-f2438831f4d1" />


### Student Dashboard
<img width="1917" height="1198" alt="Screenshot 2026-12-26 152258" src="https://github.com/user-attachments/assets/b606d1c5-f7cd-4485-b1ae-4e895c31c260" />
<img width="1917" height="1198" alt="Screenshot 2026-12-26 152309" src="https://github.com/user-attachments/assets/925bc208-895b-49ae-884c-4373e8fdf49d" />



### Club Management
<img width="1917" height="1198" alt="Screenshot 2026-12-26 152329" src="https://github.com/user-attachments/assets/2b8341b3-3adb-4f07-a2bf-f6c7bef0519a" />
<img width="1917" height="1198" alt="Screenshot 2026-12-26 152334" src="https://github.com/user-attachments/assets/84d194e3-0e4a-4f7d-b413-34b4da5c71cc" />


### Super Admin Dashboard

<img width="1917" height="1198" alt="Screenshot 2026-12-26 152345" src="https://github.com/user-attachments/assets/63463c7d-2863-4a70-b246-255b4df8956b" />
<img width="1917" height="1198" alt="Screenshot 2026-12-26 152353" src="https://github.com/user-attachments/assets/f0bc2dce-7b6a-4327-88a0-ef3bc1e135d3" />

## Key Features

### Student Dashboard
- Explore university clubs and discover upcoming events.
- Request club memberships and track application status.
- Register for events and receive digital ticket codes.
- Manage event registrations and personal participation.
- Receive announcements and real-time in-app notification updates.
- View personal activity analytics and manage profiles.

### Club Administration
- Manage assigned clubs and membership requests.
- Approve, reject, promote, or remove members.
- Create, edit, and delete club events.
- Track registrations and check in event attendees.
- Export attendee rosters as CSV files.
- Publish announcements for club members.

### Super Administration
- Access platform-wide analytics and activity logs.
- Manage users, roles, and account status.
- Review and approve new clubs.
- Assign administrators to clubs.
- Archive or delete clubs.
- Publish campus-wide announcements.

## Technical Highlights

**Role-Based Access Control**

Implemented JWT authentication with bcryptjs password hashing and three distinct user roles. Authorization is enforced on the backend rather than relying solely on frontend route protection.

**Transactional Event Registration**

Used PostgreSQL transactions and `FOR UPDATE` row locking to handle event capacity and prevent overbooking during simultaneous registrations.

**Automated Notification System**

Built a notification service that generates persistent in-app notifications for membership activities, event registrations, cancellations, and announcements.

**Database-Driven Analytics**

Integrated Recharts with live SQL aggregations from PostgreSQL. Dashboard KPIs and visualizations reflect actual database records rather than hardcoded statistics.

**Relational Database Design**

Designed a normalized PostgreSQL schema using foreign keys, unique constraints, CHECK constraints, and indexes.

**Backend Security**

Implemented Zod request validation, parameterized SQL queries, Helmet security headers, CORS protection, and authentication rate limiting.

## Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS |
| Routing | React Router v7 |
| Data Visualization | Recharts |
| Backend | Node.js, Express, TypeScript |
| Authentication | JWT, bcryptjs |
| Validation | Zod |
| Security | Helmet, CORS, Express Rate Limit |
| Database | PostgreSQL, pg |
| Embedded Database | PGlite (WebAssembly) |
| Testing | Vitest, Supertest |

## Project Architecture

CampusConnect follows a client-server architecture with a clear separation of frontend, backend, and database responsibilities.

```text
CampusConnect/
│
├── client/
│   └── src/
│       ├── components/
│       ├── context/
│       ├── lib/
│       ├── pages/
│       └── types/
│
├── server/
│   ├── src/
│   │   ├── config.ts
│   │   ├── db/
│   │   │   ├── migrations/
│   │   │   ├── migrate.ts
│   │   │   └── seed.ts
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   └── utils/
│   │
│   └── tests/
│
├── docker-compose.yml
├── package.json
└── README.md
```

### Architectural Overview

- **Client:** Handles the user interface, navigation, authentication state, and role-specific dashboards.
- **Server:** Manages REST APIs, business logic, authentication, authorization, and notifications.
- **Database:** Stores users, clubs, memberships, events, registrations, announcements, notifications, and activity logs.

## What Makes This Project Interesting?

Some of the more challenging aspects of this project were bringing multiple features together into one consistent system.

- Managing three user roles with different permissions.
- Handling concurrent event registrations and capacity restrictions.
- Keeping notifications synchronized with user activities.
- Generating analytics directly from relational database records.
- Maintaining secure backend authorization across different resources.

Rather than treating these as separate features, CampusConnect brings them together into a single application.

## Future Scope

Some areas that could be explored further include:
- Email and push notifications.
- QR-based event check-ins.
- Calendar integration.
- More advanced participation analytics.
- Mobile application support.
