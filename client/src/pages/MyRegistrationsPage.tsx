import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Ticket, CalendarDays, MapPin, CheckCircle2, XCircle } from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { formatDateTime } from '../lib/format';
import { PageHeader, Badge, statusTone, EmptyState, ErrorState } from '../components/ui';
import type { MyRegistration } from '../types';

export function MyRegistrationsPage() {
  const toast = useToast();
  const [regs, setRegs] = useState<MyRegistration[]>([]);
  const [tab, setTab] = useState<'all' | 'registered' | 'attended' | 'cancelled'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api<{ registrations: MyRegistration[] }>('/events/my/registrations');
      setRegs(data.registrations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load registrations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCancel = async (eventId: string, title: string) => {
    try {
      await api(`/events/${eventId}/register`, { method: 'DELETE' });
      toast.info(`Cancelled registration for ${title}.`);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Cancellation failed.');
    }
  };

  const filtered = tab === 'all' ? regs : regs.filter((r) => r.registrationStatus === tab);

  return (
    <div>
      <PageHeader
        title="My Event Registrations"
        description="Access your confirmed tickets, past attendance records, and event cancellations."
        actions={
          <Link to="/events" className="btn-primary">
            Explore Events
          </Link>
        }
      />

      <div className="mb-6 flex flex-wrap gap-2">
        {[
          { id: 'all', label: `All (${regs.length})` },
          { id: 'registered', label: `Upcoming (${regs.filter((r) => r.registrationStatus === 'registered').length})` },
          { id: 'attended', label: `Attended (${regs.filter((r) => r.registrationStatus === 'attended').length})` },
          { id: 'cancelled', label: `Cancelled (${regs.filter((r) => r.registrationStatus === 'cancelled').length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              tab === t.id ? 'bg-brand-700 text-white shadow-sm' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card h-24 animate-pulse bg-slate-100" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Ticket}
          title="No registrations here"
          description="Browse upcoming campus events and reserve your seat."
          action={
            <Link to="/events" className="btn-primary">
              Browse Events
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => (
            <div key={r.registrationId} className="card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={statusTone(r.registrationStatus)}>
                    {r.registrationStatus === 'attended' && <CheckCircle2 className="h-3 w-3" />}
                    {r.registrationStatus === 'cancelled' && <XCircle className="h-3 w-3" />}
                    {r.registrationStatus}
                  </Badge>
                  <span className="text-xs font-medium text-slate-500">{r.clubName}</span>
                </div>
                <Link
                  to={`/events/${r.eventId}`}
                  className="mt-2 block text-lg font-bold text-slate-900 hover:text-brand-700"
                >
                  {r.title}
                </Link>
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" /> {formatDateTime(r.startTime)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {r.location}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-center">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Ticket</p>
                  <p className="font-mono text-sm font-bold text-slate-800">{r.ticketCode}</p>
                </div>
                {r.registrationStatus === 'registered' && (
                  <button
                    onClick={() => handleCancel(r.eventId, r.title)}
                    className="btn-secondary text-rose-600 hover:bg-rose-50"
                  >
                    Cancel
                  </button>
                )}
                <Link to={`/events/${r.eventId}`} className="btn-secondary">
                  View
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
