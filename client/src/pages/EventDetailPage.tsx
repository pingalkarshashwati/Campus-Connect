import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  MapPin,
  Users,
  Ticket,
  CheckCircle2,
  Edit3,
  Trash2,
  Download,
  UserCheck,
  XCircle,
  Clock,
} from 'lucide-react';
import { api, downloadCsv } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { formatDateTime } from '../lib/format';
import { Avatar, Badge, statusTone, ErrorState } from '../components/ui';
import { EventFormModal } from '../components/EventFormModal';
import type { CampusEvent, EventAttendee, Club } from '../types';

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();

  const [event, setEvent] = useState<CampusEvent | null>(null);
  const [attendees, setAttendees] = useState<EventAttendee[]>([]);
  const [managedClubs, setManagedClubs] = useState<Club[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const data = await api<{ event: CampusEvent }>(`/events/${id}`);
      setEvent(data.event);
      if (data.event.canManage) {
        const [attRes, clubsRes] = await Promise.all([
          api<{ attendees: EventAttendee[] }>(`/events/${id}/attendees`),
          api<{ clubs: Club[] }>('/clubs?managed=true'),
        ]);
        setAttendees(attRes.attendees);
        setManagedClubs(clubsRes.clubs);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load event.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRsvp = async () => {
    if (!event) return;
    setBusy(true);
    try {
      const res = await api<{ registration: { ticketCode: string } }>(`/events/${event.id}/register`, {
        method: 'POST',
      });
      toast.success(`Seat confirmed! Ticket: ${res.registration.ticketCode}`);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!event) return;
    setBusy(true);
    try {
      await api(`/events/${event.id}/register`, { method: 'DELETE' });
      toast.info('Your registration was cancelled.');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel registration.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!event) return;
    if (!confirm(`Delete "${event.title}"? This will remove all attendee records.`)) return;
    try {
      await api(`/events/${event.id}`, { method: 'DELETE' });
      toast.success('Event deleted.');
      navigate('/events');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const updateAttendee = async (registrationId: string, status: string) => {
    if (!event) return;
    try {
      await api(`/events/${event.id}/attendees/${registrationId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast.success('Attendance updated.');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleExport = async () => {
    if (!event) return;
    try {
      await downloadCsv(`/events/${event.id}/attendees/export`, `${event.title.toLowerCase().replace(/\s+/g, '-')}-attendees.csv`);
      toast.success('Attendee CSV downloaded.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  if (loading) {
    return <div className="card h-96 animate-pulse bg-slate-100" />;
  }

  if (error || !event) {
    return (
      <div>
        <button onClick={() => navigate('/events')} className="btn-ghost mb-4">
          <ArrowLeft className="h-4 w-4" /> Back to Events
        </button>
        <ErrorState message={error || 'Event not found.'} onRetry={load} />
      </div>
    );
  }

  const pct = Math.min(100, Math.round((event.registeredCount / event.capacity) * 100));
  const isFull = event.registeredCount >= event.capacity;
  const reg = event.myRegistration;

  return (
    <div className="space-y-6">
      <Link to="/events" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> Back to Events
      </Link>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main Event Details */}
        <div className="card overflow-hidden lg:col-span-2">
          <div className="h-2.5 w-full" style={{ backgroundColor: event.clubColor }} />
          <div className="p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="indigo">{event.category}</Badge>
                <Badge tone={statusTone(event.status)}>{event.status}</Badge>
                {event.isFeatured && <Badge tone="amber">Featured</Badge>}
              </div>
              {event.canManage && (
                <div className="flex items-center gap-2">
                  <button onClick={() => setEditOpen(true)} className="btn-secondary px-3 py-1.5 text-xs">
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button onClick={handleDelete} className="btn-secondary px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50">
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              )}
            </div>

            <h1 className="mt-4 text-2xl font-bold text-slate-900 sm:text-3xl">{event.title}</h1>
            <Link
              to={`/clubs/${event.clubId}`}
              className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:underline"
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: event.clubColor }}
              />
              Hosted by {event.clubName}
            </Link>

            <div className="mt-6 grid grid-cols-1 gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <CalendarDays className="mt-0.5 h-5 w-5 text-brand-700" />
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-400">Date & Time</p>
                  <p className="text-sm font-medium text-slate-900">{formatDateTime(event.startTime)}</p>
                  <p className="text-xs text-slate-500">Ends {formatDateTime(event.endTime)}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-5 w-5 text-teal-600" />
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-400">Venue</p>
                  <p className="text-sm font-medium text-slate-900">{event.location}</p>
                  {event.organizerName && (
                    <p className="text-xs text-slate-500">Organizer: {event.organizerName}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-6">
              <h2 className="text-base font-bold text-slate-900">About This Event</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                {event.description}
              </p>
            </div>
          </div>
        </div>

        {/* RSVP & Ticket Card */}
        <div className="space-y-4">
          <div className="card p-6">
            <h2 className="text-lg font-bold text-slate-900">Registration</h2>
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <Users className="h-4 w-4 text-brand-600" />
                  {event.registeredCount} / {event.capacity} registered
                </span>
                <span className={`font-semibold ${isFull ? 'text-rose-600' : 'text-teal-700'}`}>
                  {pct}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${isFull ? 'bg-rose-500' : 'bg-brand-600'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              {event.registrationDeadline && (
                <p className="mt-2 inline-flex items-center gap-1 text-xs text-slate-500">
                  <Clock className="h-3.5 w-3.5" />
                  RSVP closes {formatDateTime(event.registrationDeadline)}
                </p>
              )}
            </div>

            {reg && (reg.status === 'registered' || reg.status === 'attended') ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-xl border border-teal-200 bg-teal-50 p-4 text-center">
                  <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-800">
                    <CheckCircle2 className="h-4 w-4" />
                    {reg.status === 'attended' ? 'Checked In' : 'Seat Confirmed'}
                  </div>
                  <div className="mt-2 flex items-center justify-center gap-2 rounded-lg bg-white px-3 py-2 font-mono text-base font-bold tracking-wider text-slate-900 ring-1 ring-teal-200">
                    <Ticket className="h-4 w-4 text-teal-600" />
                    {reg.ticketCode}
                  </div>
                  <p className="mt-2 text-xs text-teal-700">Show this code at check-in</p>
                </div>
                {reg.status === 'registered' && (
                  <button
                    disabled={busy}
                    onClick={handleCancel}
                    className="btn-secondary w-full text-rose-600 hover:bg-rose-50"
                  >
                    Cancel Registration
                  </button>
                )}
              </div>
            ) : event.status === 'published' ? (
              <button
                disabled={busy || isFull}
                onClick={handleRsvp}
                className="btn-primary mt-5 w-full py-2.5"
              >
                {busy ? 'Reserving...' : isFull ? 'Event Full' : 'Reserve My Seat'}
              </button>
            ) : (
              <p className="mt-5 rounded-lg bg-slate-100 px-3 py-2.5 text-center text-sm text-slate-600">
                Registration is closed ({event.status}).
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Attendee Management Table for Club Admin / Super Admin */}
      {event.canManage && (
        <div className="card overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Attendee Roster ({attendees.length})</h2>
              <p className="text-xs text-slate-500">
                Mark check-in attendance using student ticket codes or export to CSV.
              </p>
            </div>
            <button onClick={handleExport} className="btn-secondary">
              <Download className="h-4 w-4" />
              Export CSV
            </button>
          </div>
          {attendees.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No registrations recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Attendee</th>
                    <th className="px-5 py-3 font-semibold">Department</th>
                    <th className="px-5 py-3 font-semibold">Ticket Code</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 text-right font-semibold">Check-In</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attendees.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={a.fullName} color={a.avatarColor} size="sm" />
                          <div>
                            <p className="font-semibold text-slate-900">{a.fullName}</p>
                            <p className="text-xs text-slate-500">{a.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-slate-600">{a.department}</td>
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-slate-800">
                        {a.ticketCode}
                      </td>
                      <td className="px-5 py-3">
                        <Badge tone={statusTone(a.status)}>{a.status}</Badge>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => updateAttendee(a.id, 'attended')}
                            className={`btn px-2.5 py-1 text-xs ${
                              a.status === 'attended'
                                ? 'bg-teal-600 text-white'
                                : 'bg-teal-50 text-teal-700 hover:bg-teal-100'
                            }`}
                          >
                            <UserCheck className="h-3.5 w-3.5" /> Present
                          </button>
                          <button
                            onClick={() => updateAttendee(a.id, 'no_show')}
                            className="btn bg-slate-100 px-2.5 py-1 text-xs text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <XCircle className="h-3.5 w-3.5" /> No-show
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <EventFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onSaved={load}
        clubs={managedClubs}
        initialEvent={event}
      />
    </div>
  );
}
