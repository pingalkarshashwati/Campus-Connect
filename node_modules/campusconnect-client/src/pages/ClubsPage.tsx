import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Search, Plus, Users, CalendarDays, MapPin, Lock, CheckCircle2, Clock } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, Badge, statusTone, EmptyState, ErrorState } from '../components/ui';
import { ClubFormModal } from '../components/ClubFormModal';
import type { Club } from '../types';

export function ClubsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const canCreate = user?.role === 'club_admin' || user?.role === 'super_admin';

  const [clubs, setClubs] = useState<Club[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [scopeTab, setScopeTab] = useState<'all' | 'mine' | 'managed'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [busyClubId, setBusyClubId] = useState<string | null>(null);

  const loadClubs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (category !== 'all') qs.set('category', category);
      if (scopeTab === 'mine') qs.set('mine', 'true');
      if (scopeTab === 'managed') qs.set('managed', 'true');
      const data = await api<{ clubs: Club[]; categories: string[] }>(`/clubs?${qs.toString()}`);
      setClubs(data.clubs);
      setCategories(data.categories);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load clubs.');
    } finally {
      setLoading(false);
    }
  }, [search, category, scopeTab]);

  useEffect(() => {
    const t = setTimeout(loadClubs, 180);
    return () => clearTimeout(t);
  }, [loadClubs]);

  const handleJoin = async (club: Club) => {
    setBusyClubId(club.id);
    try {
      const res = await api<{ status: string; message: string }>(`/clubs/${club.id}/join`, {
        method: 'POST',
      });
      toast.success(res.message);
      loadClubs();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not join club.');
    } finally {
      setBusyClubId(null);
    }
  };

  const handleLeave = async (club: Club) => {
    setBusyClubId(club.id);
    try {
      await api(`/clubs/${club.id}/leave`, { method: 'POST' });
      toast.info(`Left ${club.name}.`);
      loadClubs();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not leave club.');
    } finally {
      setBusyClubId(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Campus Clubs"
        description="Discover student organizations, submit membership requests, and manage your communities."
        actions={
          canCreate && (
            <button onClick={() => setCreateOpen(true)} className="btn-primary">
              <Plus className="h-4 w-4" />
              Create Club
            </button>
          )
        }
      />

      {/* Filter Toolbar */}
      <div className="card mb-6 flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: 'All Clubs' },
            { id: 'mine', label: 'My Clubs' },
            ...(canCreate ? [{ id: 'managed', label: 'Managed by Me' }] : []),
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setScopeTab(tab.id as 'all' | 'mine' | 'managed')}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                scopeTab === tab.id
                  ? 'bg-brand-700 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input pl-9 sm:w-64"
              placeholder="Search clubs..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="input sm:w-48"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={loadClubs} />
      ) : loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="card h-64 animate-pulse bg-slate-100" />
          ))}
        </div>
      ) : clubs.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No clubs found"
          description="Try adjusting your search query or category filter."
          action={
            <button
              onClick={() => {
                setSearch('');
                setCategory('all');
                setScopeTab('all');
              }}
              className="btn-secondary"
            >
              Clear Filters
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {clubs.map((club) => (
            <div key={club.id} className="card flex flex-col overflow-hidden transition hover:border-slate-300">
              <div className="h-2 w-full" style={{ backgroundColor: club.logoColor }} />
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white shadow-sm"
                      style={{ backgroundColor: club.logoColor }}
                    >
                      {club.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <Link
                        to={`/clubs/${club.id}`}
                        className="line-clamp-1 font-display text-base font-bold text-slate-900 hover:text-brand-700"
                      >
                        {club.name}
                      </Link>
                      <p className="text-xs font-medium text-slate-500">{club.category}</p>
                    </div>
                  </div>
                  {club.status !== 'active' && (
                    <Badge tone={statusTone(club.status)}>{club.status}</Badge>
                  )}
                </div>

                <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600">
                  {club.description}
                </p>

                <div className="mt-4 space-y-1.5 text-xs text-slate-500">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <span className="truncate">{club.location}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    <span>{club.meetingSchedule}</span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                    <Users className="h-3.5 w-3.5 text-brand-600" />
                    {club.memberCount} members
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                    <CalendarDays className="h-3.5 w-3.5 text-teal-600" />
                    {club.upcomingEventsCount || 0} upcoming
                  </span>
                  {club.requiresApproval && (
                    <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                      <Lock className="h-3 w-3" />
                      Approval
                    </span>
                  )}
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <Link to={`/clubs/${club.id}`} className="btn-secondary flex-1">
                    View Club
                  </Link>
                  {club.status === 'active' &&
                    (club.myMembershipStatus === 'approved' ? (
                      <button
                        disabled={busyClubId === club.id}
                        onClick={() => handleLeave(club)}
                        className="btn bg-teal-50 text-teal-700 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Joined
                      </button>
                    ) : club.myMembershipStatus === 'pending' ? (
                      <button
                        disabled={busyClubId === club.id}
                        onClick={() => handleLeave(club)}
                        className="btn bg-amber-50 text-amber-800 hover:bg-amber-100"
                      >
                        <Clock className="h-4 w-4" />
                        Pending
                      </button>
                    ) : (
                      <button
                        disabled={busyClubId === club.id}
                        onClick={() => handleJoin(club)}
                        className="btn-primary"
                      >
                        {club.requiresApproval ? 'Request' : 'Join'}
                      </button>
                    ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ClubFormModal open={createOpen} onClose={() => setCreateOpen(false)} onSaved={loadClubs} />
    </div>
  );
}
