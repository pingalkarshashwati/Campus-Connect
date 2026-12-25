import { Link } from 'react-router-dom';
import {
  GraduationCap,
  Users,
  CalendarDays,
  BarChart3,
  Bell,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function LandingPage() {
  const { user } = useAuth();

  const features = [
    {
      icon: Users,
      title: 'Club Discovery & Memberships',
      desc: 'Browse student organizations by category, join instantly or request approval, and manage officers and rosters.',
      color: 'bg-brand-50 text-brand-700',
    },
    {
      icon: CalendarDays,
      title: 'Event RSVPs & Check-In',
      desc: 'Transactional seat capacity tracking, digital ticket codes, attendance check-in, and one-click CSV exports.',
      color: 'bg-teal-50 text-teal-700',
    },
    {
      icon: Bell,
      title: 'Announcements & Notifications',
      desc: 'Campus-wide and club-scoped updates with priority levels, pinning, and automatic in-app notification fan-out.',
      color: 'bg-amber-50 text-amber-700',
    },
    {
      icon: BarChart3,
      title: 'Role-Based Analytics',
      desc: 'Live PostgreSQL-backed dashboards and charts tailored to students, club administrators, and campus leadership.',
      color: 'bg-violet-50 text-violet-700',
    },
    {
      icon: ShieldCheck,
      title: 'Secure RBAC Authorization',
      desc: 'Strict server-side JWT authentication, role guards, resource ownership checks, and validated REST endpoints.',
      color: 'bg-rose-50 text-rose-700',
    },
    {
      icon: Sparkles,
      title: 'Modern Responsive Workspace',
      desc: 'Designed for fast campus workflows on desktop, tablet, and mobile with clean loading states and instant feedback.',
      color: 'bg-sky-50 text-sky-700',
    },
  ];

  return (
    <div className="min-h-screen bg-white">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-700 text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className="font-display text-lg font-extrabold tracking-tight text-slate-900">
              Campus<span className="text-brand-700">Connect</span>
            </span>
          </Link>

          <div className="flex items-center gap-3">
            {user ? (
              <Link to="/dashboard" className="btn-primary">
                Go to Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn-ghost">
                  Sign in
                </Link>
                <Link to="/register" className="btn-primary">
                  Create account
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-100 bg-gradient-to-b from-brand-50/60 via-white to-white">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1 text-xs font-semibold text-brand-700">
              <Sparkles className="h-3.5 w-3.5" />
              One unified platform for campus life
            </div>
            <h1 className="mt-6 font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-6xl">
              Connect every student, club, and event in one place.
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              CampusConnect replaces scattered spreadsheets and group chats with role-based dashboards,
              event ticketing, membership approvals, announcements, and real-time analytics.
            </p>
            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link to={user ? '/dashboard' : '/register'} className="btn-primary w-full px-6 py-3 text-base sm:w-auto">
                {user ? 'Open Dashboard' : 'Get Started Free'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/login" className="btn-secondary w-full px-6 py-3 text-base sm:w-auto">
                Sign in with Demo Role
              </Link>
            </div>
          </div>

          {/* Role Preview Strip */}
          <div className="mx-auto mt-16 grid max-w-5xl grid-cols-1 gap-4 md:grid-cols-3">
            {[
              {
                role: 'For Students',
                badge: 'Student Portal',
                points: ['Join clubs & track approvals', 'RSVP with digital ticket codes', 'Personal participation stats'],
              },
              {
                role: 'For Club Admins',
                badge: 'Operations Suite',
                points: ['Approve member requests', 'Host events & check in attendees', 'Post announcements & export CSV'],
              },
              {
                role: 'For Super Admins',
                badge: 'Campus Oversight',
                points: ['Approve & govern organizations', 'Manage user roles & access', 'Campus-wide analytics & audit log'],
              },
            ].map((item) => (
              <div key={item.role} className="card p-6">
                <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                  {item.badge}
                </span>
                <h3 className="mt-3 text-lg font-bold text-slate-900">{item.role}</h3>
                <ul className="mt-3 space-y-2">
                  {item.points.map((pt) => (
                    <li key={pt} className="flex items-start gap-2 text-sm text-slate-600">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold text-slate-900">Built end-to-end for real campus workflows</h2>
          <p className="mt-3 text-slate-600">
            Every workflow connects directly to the REST API and PostgreSQL database with full validation and authorization.
          </p>
        </div>
        <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="card p-6 transition hover:border-slate-300">
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${f.color}`}>
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-100 bg-slate-50 py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-sm text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 font-medium text-slate-700">
            <GraduationCap className="h-4 w-4 text-brand-700" />
            <span>CampusConnect</span>
          </div>
          <p>University Clubs, Events & Student Engagement Platform</p>
        </div>
      </footer>
    </div>
  );
}
