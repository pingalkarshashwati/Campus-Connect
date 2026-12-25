import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Plus,
  CalendarDays,
  MapPin,
  Users,
  Sparkles,
  CheckCircle2,
  LayoutGrid,
  List,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDateTime } from '../lib/format';
import { PageHeader, Badge, statusTone, EmptyState, ErrorState } from '../components/ui';
import { EventFormModal } from '../components/EventFormModal';
import type { CampusEvent, Club } from '../types';

export function EventsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const canCreate = user?.role === 'club_admin' || user?.role === 'super_admin';

  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [managedClubs, setManagedClubs] = useState<Club[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [timeframe, setTimeframe] = useState<'upcoming' | 'all' | 'past'>('upcoming');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (category !== 'all') qs.set('category', category);
      if (timeframe !== 'all') qs.set('timeframe', timeframe);
      const data = await api<{ events: CampusEvent[]; categories: string[] }>(`/events?${qs.toString()}`);
      setEvents(data.events);
      setCategories(data.categories);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load events.');
    } finally {
      setLoading(false);
    }
  }, [search, category, timeframe]);

  useEffect(() => {
    const t = setTimeout(loadEvents, 180);
    return () => clearTimeout(t);
  }, [loadEvents]);

  useEffect(() => {
    if (!canCreate) return;
    api<{ clubs: Club[] }>('/clubs?managed=true')
      .then((d) => setManagedClubs(d.clubs))
      .catch(() => {});
  }, [canCreate]);

  const handleRsvp = async (ev: CampusEvent) => {
    setBusyId(ev.id);
    try {
      const res = await api<{ registration: { ticketCode: string } }>(`/events/${ev.id}/register`, {
        method: 'POST',
      });
      toast.success(`Registered! Ticket: ${res.registration.ticketCode}`);
      loadEvents();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (ev: CampusEvent) => {
    setBusyId(ev.id);
    try {
      await api(`/events/${ev.id}/register`, { method: 'DELETE' });
      toast.info(`Cancelled registration for ${ev.title}.`);
      loadEvents();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Cancellation failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Campus Events"
        description="Browse workshops, hackathons, showcases, and socials. Reserve your seat instantly."
        actions={
          canCreate && (
            <button onClick={() => setCreateOpen(true)} className="btn-primary">
              <Plus className="h-4 w-4" />
              Create Event
            </button>
          )
        }
      />

      {/* Toolbar */}
      <div className="card mb-6 flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'upcoming', label: 'Upcoming' },
            { id: 'all', label: 'All Events' },
            { id: 'past', label: 'Past' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setTimeframe(tab.id as typeof timeframe)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                timeframe === tab.id
                  ? 'bg-brand-700 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input pl-9 sm:w-56"
              placeholder="Search events..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="input w-auto sm:w-40"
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
          <div className="hidden rounded-lg border border-slate-200 p-0.5 sm:flex">
            <button
              onClick={() => setViewMode('grid')}
              className={`rounded-md p-1.5 ${viewMode === 'grid' ? 'bg-slate-100 text-slate-900' : 'text-slate-400'}`}
              aria-label="Grid view"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`rounded-md p-1.5 ${viewMode === 'list' ? 'bg-slate-100 text-slate-900' : 'text-slate-400'}`}
              aria-label="List view"
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={loadEvents} />
      ) : loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="card h-64 animate-pulse bg-slate-100" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No matching events"
          description="Try switching timeframes or clearing your search filters."
          action={
            <button
              onClick={() => {
                setSearch('');
                setCategory('all');
                setTimeframe('all');
              }}
              className="btn-secondary"
            >
              Show All Events
            </button>
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {events.map((ev) => {
            const pct = Math.min(100, Math.round((ev.registeredCount / ev.capacity) * 100));
            const isFull = ev.registeredCount >= ev.capacity;
            const isRegistered = ev.myRegistrationStatus === 'registered';
            const isAttended = ev.myRegistrationStatus === 'attended';
            return (
              <div key={ev.id} className="card flex flex-col overflow-hidden transition hover:border-slate-300">
                <div className="h-1.5 w-full" style={{ backgroundColor: ev.clubColor }} />
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="indigo">{ev.category}</Badge>
                    {ev.isFeatured && (
                      <Badge tone="amber">
                        <Sparkles className="h-3 w-3" /> Featured
                      </Badge>
                    )}
                    {ev.status !== 'published' && (
                      <Badge tone={statusTone(ev.status)}>{ev.status}</Badge>
                    )}
                  </div>

                  <Link
                    to={`/events/${ev.id}`}
                    className="mt-3 font-display text-lg font-bold leading-snug text-slate-900 hover:text-brand-700"
                  >
                    {ev.title}
                  </Link>
                  <p className="mt-0.5 text-xs font-medium text-slate-500">{ev.clubName}</p>
                  <p className="mt-2.5 line-clamp-2 text-sm text-slate-600">{ev.description}</p>

                  <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-3.5 w-3.5 text-brand-600" />
                      <span>{formatDateTime(ev.startTime)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      <span className="truncate">{ev.location}</span>
                    </div>
                  </div>

                  {/* Seat Capacity Bar */}
                  <div className="mt-4">
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                        <Users className="h-3.5 w-3.5" />
                        {ev.registeredCount} / {ev.capacity} seats filled
                      </span>
                      <span className={`font-semibold ${isFull ? 'text-rose-600' : 'text-teal-700'}`}>
                        {isFull ? 'Full' : `${ev.capacity - ev.registeredCount} left`}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${isFull ? 'bg-rose-500' : 'bg-brand-600'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-5 flex items-center gap-2">
                    <Link to={`/events/${ev.id}`} className="btn-secondary flex-1">
                      Details
                    </Link>
                    {isAttended ? (
                      <Badge tone="teal" className="px-3 py-2 text-xs">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Attended
                      </Badge>
                    ) : isRegistered ? (
                      <button
                        disabled={busyId === ev.id}
                        onClick={() => handleCancel(ev)}
                        className="btn bg-teal-50 text-teal-700 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Registered
                      </button>
                    ) : ev.status === 'published' ? (
                      <button
                        disabled={busyId === ev.id || isFull}
                        onClick={() => handleRsvp(ev)}
                        className="btn-primary"
                      >
                        {isFull ? 'Full' : 'RSVP'}
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Event</th>
                  <th className="px-5 py-3 font-semibold">Club</th>
                  <th className="px-5 py-3 font-semibold">Date</th>
                  <th className="px-5 py-3 font-semibold">Seats</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <Link to={`/events/${ev.id}`} className="font-semibold text-slate-900 hover:text-brand-700">
                        {ev.title}
                      </Link>
                      <p className="text-xs text-slate-500">{ev.location}</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{ev.clubName}</td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">{formatDateTime(ev.startTime)}</td>
                    <td className="px-5 py-3.5 tabular-nums text-slate-700">
                      {ev.registeredCount}/{ev.capacity}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={statusTone(ev.status)}>{ev.status}</Badge>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link to={`/events/${ev.id}`} className="text-sm font-medium text-brand-700 hover:underline">
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <EventFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={loadEvents}
        clubs={managedClubs}
      />
    </div>
  );
}
