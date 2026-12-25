import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  CalendarDays,
  CheckCircle2,
  Bell,
  Clock,
  TrendingUp,
  Ticket,
  ArrowRight,
  Building2,
  ShieldCheck,
  UserCheck,
  XCircle,
  Megaphone,
  Activity,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDateTime, formatRelative } from '../lib/format';
import {
  PageHeader,
  StatCard,
  Badge,
  statusTone,
  LoadingCards,
  ErrorState,
  Avatar,
} from '../components/ui';
import type {
  DashboardData,
  StudentDashboardData,
  ClubAdminDashboardData,
  SuperAdminDashboardData,
} from '../types';

const PIE_COLORS = ['#4338CA', '#0D9488', '#DB2777', '#EA580C', '#7C3AED', '#2563EB', '#16A34A'];

export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api<DashboardData>('/analytics/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div>
        <PageHeader title={`Welcome back, ${user?.fullName.split(' ')[0]}`} description="Loading your live campus overview..." />
        <LoadingCards count={4} />
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="card h-72 animate-pulse bg-slate-100" />
          <div className="card h-72 animate-pulse bg-slate-100" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error || 'Unable to load dashboard data.'} onRetry={load} />;
  }

  if (data.role === 'student') return <StudentDashboard data={data} firstName={user?.fullName.split(' ')[0] || 'Student'} />;
  if (data.role === 'club_admin') return <ClubAdminDashboard data={data} onRefresh={load} />;
  return <SuperAdminDashboard data={data} onRefresh={load} />;
}

function StudentDashboard({ data, firstName }: { data: StudentDashboardData; firstName: string }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description="Track your upcoming events, active club memberships, and campus updates."
        actions={
          <>
            <Link to="/clubs" className="btn-secondary">
              Explore Clubs
            </Link>
            <Link to="/events" className="btn-primary">
              Browse Events
              <ArrowRight className="h-4 w-4" />
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Registered Events"
          value={data.stats.registeredEvents}
          hint="Upcoming RSVPs"
          icon={CalendarDays}
          accent="indigo"
        />
        <StatCard
          label="Events Attended"
          value={data.stats.attendedEvents}
          hint="Checked-in history"
          icon={CheckCircle2}
          accent="teal"
        />
        <StatCard
          label="Joined Clubs"
          value={data.stats.joinedClubs}
          hint={data.stats.pendingClubs > 0 ? `${data.stats.pendingClubs} pending review` : 'Active memberships'}
          icon={Users}
          accent="violet"
        />
        <StatCard
          label="Unread Alerts"
          value={data.stats.unreadNotifications}
          hint="Notifications waiting"
          icon={Bell}
          accent="amber"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Upcoming Events */}
        <div className="card p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Your Upcoming Schedule</h2>
              <p className="text-xs text-slate-500">Confirmed registrations with ticket codes</p>
            </div>
            <Link to="/my-events" className="text-sm font-medium text-brand-700 hover:underline">
              View all
            </Link>
          </div>
          {data.upcomingEvents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center">
              <Ticket className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-medium text-slate-600">No upcoming events yet</p>
              <Link to="/events" className="btn-secondary mt-3">
                Find an event
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.upcomingEvents.map((ev) => (
                <Link
                  key={ev.id}
                  to={`/events/${ev.id}`}
                  className="flex flex-col justify-between gap-3 py-3.5 transition hover:bg-slate-50/70 sm:flex-row sm:items-center"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: ev.clubColor }}
                    />
                    <div>
                      <p className="font-semibold text-slate-900">{ev.title}</p>
                      <p className="text-xs text-slate-500">
                        {ev.clubName} · {ev.location} · {formatDateTime(ev.startTime)}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 pl-5 sm:pl-0">
                    <span className="whitespace-nowrap rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-700">
                      {ev.ticketCode}
                    </span>
                    <Badge tone="teal">Confirmed</Badge>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* My Clubs */}
        <div className="card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">My Clubs</h2>
            <Link to="/clubs" className="text-sm font-medium text-brand-700 hover:underline">
              Browse
            </Link>
          </div>
          {data.myClubs.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              You have not joined any clubs yet.
            </p>
          ) : (
            <div className="space-y-3">
              {data.myClubs.map((c) => (
                <Link
                  key={c.id}
                  to={`/clubs/${c.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 transition hover:border-slate-200 hover:bg-slate-50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                      style={{ backgroundColor: c.logoColor }}
                    >
                      {c.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{c.name}</p>
                      <p className="text-xs text-slate-500">
                        {c.memberCount} {c.memberCount === 1 ? 'member' : 'members'}
                      </p>
                    </div>
                  </div>
                  <Badge tone={statusTone(c.status)}>{c.status === 'pending' ? 'Pending' : c.role}</Badge>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Participation Chart */}
        <div className="card p-6">
          <h2 className="text-lg font-bold text-slate-900">My Participation Trend</h2>
          <p className="mb-4 text-xs text-slate-500">Event registrations and attendance over the last 6 months</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.activityTrend}>
                <defs>
                  <linearGradient id="regGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4338CA" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#4338CA" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="attGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D9488" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#0D9488" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0' }} />
                <Area type="monotone" dataKey="count" name="Registered" stroke="#4338CA" strokeWidth={2} fill="url(#regGrad)" />
                <Area type="monotone" dataKey="attended" name="Attended" stroke="#0D9488" strokeWidth={2} fill="url(#attGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Announcements */}
        <div className="card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Latest Announcements</h2>
            <Link to="/announcements" className="text-sm font-medium text-brand-700 hover:underline">
              Open feed
            </Link>
          </div>
          <div className="space-y-3">
            {data.recentAnnouncements.map((a) => (
              <div key={a.id} className="rounded-xl border border-slate-100 p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={statusTone(a.priority)}>{a.priority}</Badge>
                  <span className="text-xs font-medium text-slate-500">
                    {a.scope === 'campus' ? 'Campus-wide' : a.clubName}
                  </span>
                  <span className="ml-auto text-xs text-slate-400">{formatRelative(a.createdAt)}</span>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-slate-900">{a.title}</p>
                <p className="mt-1 line-clamp-2 text-xs text-slate-600">{a.content}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function ClubAdminDashboard({
  data,
  onRefresh,
}: {
  data: ClubAdminDashboardData;
  onRefresh: () => void;
}) {
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleMemberDecision = async (clubId: string, membershipId: string, status: 'approved' | 'rejected') => {
    setBusyId(membershipId);
    try {
      await api(`/clubs/${clubId}/members/${membershipId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast.success(status === 'approved' ? 'Member approved!' : 'Request declined.');
      onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Club Administrator Dashboard"
        description="Manage memberships, track event attendance, and engage your student community."
        actions={
          <>
            <Link to="/announcements" className="btn-secondary">
              <Megaphone className="h-4 w-4" />
              Post Announcement
            </Link>
            <Link to="/events" className="btn-primary">
              Manage Events
              <ArrowRight className="h-4 w-4" />
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Members"
          value={data.stats.totalMembers}
          hint={`Across ${data.stats.managedClubs} club(s)`}
          icon={Users}
          accent="indigo"
        />
        <StatCard
          label="Pending Requests"
          value={data.stats.pendingRequests}
          hint="Awaiting your review"
          icon={Clock}
          accent="amber"
        />
        <StatCard
          label="Upcoming Events"
          value={data.stats.upcomingEvents}
          hint={`${data.stats.totalRegistrations} total RSVPs`}
          icon={CalendarDays}
          accent="violet"
        />
        <StatCard
          label="Attendance Rate"
          value={`${data.stats.attendanceRate}%`}
          hint="Checked-in vs resolved"
          icon={TrendingUp}
          accent="teal"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card p-6">
          <h2 className="text-lg font-bold text-slate-900">Registrations by Event</h2>
          <p className="mb-4 text-xs text-slate-500">Registered vs attended counts across your club events</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.eventsChart.map((e) => ({ ...e, shortTitle: e.title.slice(0, 16) + (e.title.length > 16 ? '…' : '') }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="shortTitle" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0' }} />
                <Legend />
                <Bar dataKey="registered" name="Registered" fill="#4338CA" radius={[6, 6, 0, 0]} />
                <Bar dataKey="attended" name="Attended" fill="#0D9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-6">
          <h2 className="text-lg font-bold text-slate-900">6-Month Registration Trend</h2>
          <p className="mb-4 text-xs text-slate-500">Total student sign-ups across your managed clubs</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.registrationTrend}>
                <defs>
                  <linearGradient id="caReg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4338CA" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#4338CA" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0' }} />
                <Area type="monotone" dataKey="count" name="Registrations" stroke="#4338CA" strokeWidth={2.5} fill="url(#caReg)" />
                <Area type="monotone" dataKey="attended" name="Attended" stroke="#0D9488" strokeWidth={2} fillOpacity={0} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Pending Requests Queue */}
        <div className="card p-6">
          <h2 className="text-lg font-bold text-slate-900">Pending Membership Requests</h2>
          <p className="mb-4 text-xs text-slate-500">Approve or decline student applications right here</p>
          {data.pendingMemberships.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">All caught up! No pending requests.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.pendingMemberships.map((m) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">{m.userName}</p>
                    <p className="text-xs text-slate-500">
                      {m.clubName} · {m.department} · {formatRelative(m.requestedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      disabled={busyId === m.id}
                      onClick={() => handleMemberDecision(m.clubId, m.id, 'approved')}
                      className="btn bg-teal-600 px-3 py-1.5 text-xs text-white hover:bg-teal-700"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      disabled={busyId === m.id}
                      onClick={() => handleMemberDecision(m.clubId, m.id, 'rejected')}
                      className="btn-secondary px-2.5 py-1.5 text-xs text-rose-600 hover:bg-rose-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Managed Clubs */}
        <div className="card p-6">
          <h2 className="text-lg font-bold text-slate-900">Your Managed Clubs</h2>
          <p className="mb-4 text-xs text-slate-500">Click any club to edit settings, members, and events</p>
          <div className="space-y-3">
            {data.clubs.map((c) => (
              <Link
                key={c.id}
                to={`/clubs/${c.id}`}
                className="flex items-center justify-between rounded-xl border border-slate-100 p-3.5 transition hover:border-slate-200 hover:bg-slate-50"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-xs font-bold text-white"
                    style={{ backgroundColor: c.logoColor }}
                  >
                    {c.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">{c.name}</p>
                    <p className="text-xs text-slate-500">
                      {c.memberCount} {c.memberCount === 1 ? 'member' : 'members'} · {c.eventCount}{' '}
                      {c.eventCount === 1 ? 'event' : 'events'}
                      {c.pendingCount > 0 ? ` · ${c.pendingCount} pending` : ''}
                    </p>
                  </div>
                </div>
                <Badge tone={statusTone(c.status)}>{c.status}</Badge>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function SuperAdminDashboard({
  data,
  onRefresh,
}: {
  data: SuperAdminDashboardData;
  onRefresh: () => void;
}) {
  const toast = useToast();
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const approveClub = async (id: string, name: string) => {
    setApprovingId(id);
    try {
      await api(`/clubs/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'active' }),
      });
      toast.success(`"${name}" is now active!`);
      onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setApprovingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Super Admin Dashboard"
        description="Real-time overview of students, clubs, events, engagement, and governance."
        actions={
          <>
            <Link to="/admin/users" className="btn-secondary">
              <ShieldCheck className="h-4 w-4" />
              Manage Users
            </Link>
            <Link to="/admin/clubs" className="btn-primary">
              <Building2 className="h-4 w-4" />
              Club Governance
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Active Users"
          value={data.stats.totalUsers}
          hint={`${data.stats.totalStudents} students`}
          icon={Users}
          accent="indigo"
        />
        <StatCard
          label="Active Clubs"
          value={data.stats.activeClubs}
          hint={data.stats.pendingClubs > 0 ? `${data.stats.pendingClubs} pending approval` : 'All reviewed'}
          icon={Building2}
          accent="violet"
        />
        <StatCard
          label="Total Events"
          value={data.stats.totalEvents}
          hint={`${data.stats.upcomingEvents} upcoming`}
          icon={CalendarDays}
          accent="amber"
        />
        <StatCard
          label="Attendance Rate"
          value={`${data.stats.attendanceRate}%`}
          hint={`${data.stats.totalRegistrations} total registrations`}
          icon={TrendingUp}
          accent="teal"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card p-6 lg:col-span-2">
          <h2 className="text-lg font-bold text-slate-900">Campus Registration & Attendance Trend</h2>
          <p className="mb-4 text-xs text-slate-500">Live monthly totals from PostgreSQL records</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.registrationTrend}>
                <defs>
                  <linearGradient id="saReg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4338CA" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#4338CA" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="saAtt" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D9488" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#0D9488" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0' }} />
                <Legend />
                <Area type="monotone" dataKey="count" name="Registrations" stroke="#4338CA" strokeWidth={2.5} fill="url(#saReg)" />
                <Area type="monotone" dataKey="attended" name="Attended" stroke="#0D9488" strokeWidth={2.5} fill="url(#saAtt)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-6">
          <h2 className="text-lg font-bold text-slate-900">Clubs by Category</h2>
          <p className="mb-2 text-xs text-slate-500">Distribution across campus</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.clubsByCategory}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={3}
                >
                  {data.clubsByCategory.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0' }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Pending Club Approvals + Top Clubs */}
        <div className="space-y-6">
          {data.pendingClubs.length > 0 && (
            <div className="card border-amber-200 bg-amber-50/40 p-6">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">Pending Club Approvals</h2>
                <Badge tone="amber">{data.pendingClubs.length} awaiting</Badge>
              </div>
              <div className="space-y-2.5">
                {data.pendingClubs.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-white p-3.5"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">{c.name}</p>
                      <p className="text-xs text-slate-500">
                        {c.category} · Submitted by {c.adminName || 'Admin'}
                      </p>
                    </div>
                    <button
                      disabled={approvingId === c.id}
                      onClick={() => approveClub(c.id, c.name)}
                      className="btn bg-teal-600 px-3 py-1.5 text-xs text-white hover:bg-teal-700"
                    >
                      Approve
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="card p-6">
            <h2 className="mb-4 text-lg font-bold text-slate-900">Top Clubs by Membership</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th className="pb-2.5 font-semibold">Club</th>
                    <th className="pb-2.5 text-right font-semibold">Members</th>
                    <th className="pb-2.5 text-right font-semibold">Events</th>
                    <th className="pb-2.5 text-right font-semibold">RSVPs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.topClubs.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-3">
                        <Link to={`/clubs/${c.id}`} className="flex items-center gap-2.5 font-semibold text-slate-900 hover:text-brand-700">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: c.logoColor }}
                          />
                          {c.name}
                        </Link>
                      </td>
                      <td className="py-3 text-right tabular-nums text-slate-700">{c.members}</td>
                      <td className="py-3 text-right tabular-nums text-slate-700">{c.events}</td>
                      <td className="py-3 text-right tabular-nums font-semibold text-brand-700">
                        {c.registrations}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Audit / Activity Log */}
        <div className="card p-6">
          <div className="mb-4 flex items-center gap-2">
            <Activity className="h-5 w-5 text-brand-700" />
            <h2 className="text-lg font-bold text-slate-900">Recent Platform Activity</h2>
          </div>
          <div className="space-y-3.5">
            {data.recentActivity.map((item) => (
              <div key={item.id} className="flex items-start gap-3">
                <Avatar
                  name={item.actorName || 'System'}
                  color={item.actorColor || '#64748B'}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-800">{item.summary}</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {formatRelative(item.createdAt)} · <span className="font-mono">{item.action}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
