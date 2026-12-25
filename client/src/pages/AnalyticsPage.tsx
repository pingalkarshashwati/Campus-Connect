import { useState, useEffect, useCallback } from 'react';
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
import { BarChart3, TrendingUp, Users, CalendarDays, Award } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader, StatCard, ErrorState, LoadingCards } from '../components/ui';
import type { DashboardData } from '../types';

const PALETTE = ['#4338CA', '#0D9488', '#DB2777', '#EA580C', '#7C3AED', '#2563EB', '#16A34A'];

export function AnalyticsPage() {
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
      setError(err instanceof Error ? err.message : 'Failed to load analytics.');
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
        <PageHeader title="Analytics & Reports" description="Aggregating live metrics from PostgreSQL..." />
        <LoadingCards count={4} />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error || 'Unable to load analytics.'} onRetry={load} />;
  }

  if (data.role === 'student') {
    const rate =
      data.stats.totalParticipation > 0
        ? Math.round((data.stats.attendedEvents / data.stats.totalParticipation) * 100)
        : 0;
    return (
      <div className="space-y-6">
        <PageHeader
          title="My Engagement Analytics"
          description="Personal activity insights computed directly from your registrations and club memberships."
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Total Participations" value={data.stats.totalParticipation} icon={BarChart3} accent="indigo" />
          <StatCard label="Events Attended" value={data.stats.attendedEvents} icon={Award} accent="teal" />
          <StatCard label="Completion Rate" value={`${rate}%`} icon={TrendingUp} accent="violet" />
          <StatCard label="Active Clubs" value={data.stats.joinedClubs} icon={Users} accent="amber" />
        </div>
        <div className="card p-6">
          <h2 className="text-lg font-bold text-slate-900">6-Month Registration vs Attendance</h2>
          <div className="mt-4 h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.activityTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0' }} />
                <Legend />
                <Bar dataKey="count" name="Registered" fill="#4338CA" radius={[6, 6, 0, 0]} />
                <Bar dataKey="attended" name="Attended" fill="#0D9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    );
  }

  if (data.role === 'club_admin') {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Club Performance Analytics"
          description="Live turnout, capacity utilization, and membership growth for clubs you manage."
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Managed Clubs" value={data.stats.managedClubs} icon={Users} accent="indigo" />
          <StatCard label="Total Members" value={data.stats.totalMembers} icon={Award} accent="violet" />
          <StatCard label="Total RSVPs" value={data.stats.totalRegistrations} icon={CalendarDays} accent="amber" />
          <StatCard label="Attendance Rate" value={`${data.stats.attendanceRate}%`} icon={TrendingUp} accent="teal" />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="card p-6">
            <h2 className="mb-4 text-lg font-bold text-slate-900">Event Capacity vs Turnout</h2>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.eventsChart.map((e) => ({ ...e, short: e.title.slice(0, 14) }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="short" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0' }} />
                  <Legend />
                  <Bar dataKey="capacity" name="Capacity" fill="#CBD5E1" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="registered" name="Registered" fill="#4338CA" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="attended" name="Attended" fill="#0D9488" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card p-6">
            <h2 className="mb-4 text-lg font-bold text-slate-900">Monthly Registration Volume</h2>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.registrationTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0' }} />
                  <Legend />
                  <Area type="monotone" dataKey="count" name="Registered" stroke="#4338CA" fill="#EEF2FF" strokeWidth={2.5} />
                  <Area type="monotone" dataKey="attended" name="Attended" stroke="#0D9488" fill="#CCFBF1" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus-Wide Analytics"
        description="Comprehensive reports across every organization, event, and student account."
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active Users" value={data.stats.totalUsers} icon={Users} accent="indigo" />
        <StatCard label="Active Clubs" value={data.stats.activeClubs} icon={Award} accent="violet" />
        <StatCard label="Total Registrations" value={data.stats.totalRegistrations} icon={CalendarDays} accent="amber" />
        <StatCard label="Attendance Rate" value={`${data.stats.attendanceRate}%`} icon={TrendingUp} accent="teal" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card p-6">
          <h2 className="mb-4 text-lg font-bold text-slate-900">Registration & Attendance Growth</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.registrationTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0' }} />
                <Legend />
                <Area type="monotone" dataKey="count" name="Registered" stroke="#4338CA" fill="#EEF2FF" strokeWidth={2.5} />
                <Area type="monotone" dataKey="attended" name="Attended" stroke="#0D9488" fill="#CCFBF1" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-6">
          <h2 className="mb-4 text-lg font-bold text-slate-900">Events by Status</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.eventsByStatus}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={92}
                  paddingAngle={4}
                >
                  {data.eventsByStatus.map((e, i) => (
                    <Cell key={e.name} fill={PALETTE[i % PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0' }} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-6 lg:col-span-2">
          <h2 className="mb-4 text-lg font-bold text-slate-900">Top Organizations Comparison</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.topClubs}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0' }} />
                <Legend />
                <Bar dataKey="members" name="Members" fill="#4338CA" radius={[6, 6, 0, 0]} />
                <Bar dataKey="registrations" name="Event RSVPs" fill="#0D9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
