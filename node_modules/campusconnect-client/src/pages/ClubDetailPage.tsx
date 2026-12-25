import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Users,
  CalendarDays,
  Megaphone,
  MapPin,
  Clock,
  Mail,
  Settings,
  Plus,
  UserCheck,
  UserX,
  Shield,
  Trash2,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { formatDate, formatDateTime, formatRelative } from '../lib/format';
import { Avatar, Badge, statusTone, ErrorState, EmptyState } from '../components/ui';
import { ClubFormModal } from '../components/ClubFormModal';
import { EventFormModal } from '../components/EventFormModal';
import { AnnouncementFormModal } from '../components/AnnouncementFormModal';
import type { Club, ClubMember, CampusEvent, Announcement } from '../types';

export function ClubDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();

  const [club, setClub] = useState<Club | null>(null);
  const [members, setMembers] = useState<ClubMember[]>([]);
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [activeTab, setActiveTab] = useState<'overview' | 'members' | 'events' | 'announcements'>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [editClubOpen, setEditClubOpen] = useState(false);
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [annModalOpen, setAnnModalOpen] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const data = await api<{
        club: Club;
        members: ClubMember[];
        events: CampusEvent[];
        announcements: Announcement[];
      }>(`/clubs/${id}`);
      setClub(data.club);
      setMembers(data.members);
      setEvents(data.events);
      setAnnouncements(data.announcements);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load club.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleJoin = async () => {
    if (!club) return;
    setBusy(true);
    try {
      const res = await api<{ message: string }>(`/clubs/${club.id}/join`, { method: 'POST' });
      toast.success(res.message);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    if (!club) return;
    setBusy(true);
    try {
      await api(`/clubs/${club.id}/leave`, { method: 'POST' });
      toast.info(`Left ${club.name}.`);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const updateMember = async (membershipId: string, payload: { status?: string; role?: string }) => {
    if (!club) return;
    try {
      await api(`/clubs/${club.id}/members/${membershipId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      toast.success('Member record updated.');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const removeMember = async (membershipId: string, name: string) => {
    if (!club) return;
    if (!confirm(`Remove ${name} from ${club.name}?`)) return;
    try {
      await api(`/clubs/${club.id}/members/${membershipId}`, { method: 'DELETE' });
      toast.info(`Removed ${name}.`);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Removal failed.');
    }
  };

  if (loading) {
    return <div className="card h-96 animate-pulse bg-slate-100" />;
  }

  if (error || !club) {
    return (
      <div>
        <button onClick={() => navigate('/clubs')} className="btn-ghost mb-4">
          <ArrowLeft className="h-4 w-4" /> Back to Clubs
        </button>
        <ErrorState message={error || 'Club not found.'} onRetry={load} />
      </div>
    );
  }

  const pendingMembers = members.filter((m) => m.status === 'pending');

  return (
    <div className="space-y-6">
      <Link to="/clubs" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" />
        Back to Clubs Directory
      </Link>

      {/* Hero Banner */}
      <div className="card overflow-hidden">
        <div className="h-3 w-full" style={{ backgroundColor: club.logoColor }} />
        <div className="flex flex-col gap-5 p-6 md:flex-row md:items-start md:justify-between">
          <div className="flex items-start gap-4">
            <span
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-xl font-extrabold text-white shadow-sm"
              style={{ backgroundColor: club.logoColor }}
            >
              {club.name.slice(0, 2).toUpperCase()}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold text-slate-900">{club.name}</h1>
                <Badge tone={statusTone(club.status)}>{club.status}</Badge>
                {club.requiresApproval && (
                  <Badge tone="amber">
                    <Lock className="h-3 w-3" /> Approval required
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-sm font-medium text-slate-500">{club.category}</p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" /> {club.location}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-slate-400" /> {club.meetingSchedule}
                </span>
                {club.contactEmail && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-400" /> {club.contactEmail}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                  <Users className="h-3.5 w-3.5 text-brand-600" /> {club.memberCount} members
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {club.canManage && (
              <>
                <button onClick={() => setEditClubOpen(true)} className="btn-secondary">
                  <Settings className="h-4 w-4" />
                  Edit Club
                </button>
                <button onClick={() => setEventModalOpen(true)} className="btn-primary">
                  <Plus className="h-4 w-4" />
                  New Event
                </button>
              </>
            )}
            {club.status === 'active' &&
              (club.myMembership?.status === 'approved' ? (
                <button disabled={busy} onClick={handleLeave} className="btn bg-teal-50 text-teal-700 hover:bg-rose-50 hover:text-rose-700">
                  <CheckCircle2 className="h-4 w-4" />
                  Member (Leave)
                </button>
              ) : club.myMembership?.status === 'pending' ? (
                <button disabled={busy} onClick={handleLeave} className="btn bg-amber-50 text-amber-800 hover:bg-amber-100">
                  <Clock className="h-4 w-4" />
                  Cancel Request
                </button>
              ) : (
                <button disabled={busy} onClick={handleJoin} className="btn-primary">
                  {club.requiresApproval ? 'Request to Join' : 'Join Club'}
                </button>
              ))}
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex gap-1 overflow-x-auto border-t border-slate-100 px-6">
          {[
            { id: 'overview', label: 'Overview', icon: Users },
            { id: 'members', label: `Members (${members.length})${pendingMembers.length ? ` · ${pendingMembers.length} pending` : ''}`, icon: UserCheck },
            { id: 'events', label: `Events (${events.length})`, icon: CalendarDays },
            { id: 'announcements', label: `Announcements (${announcements.length})`, icon: Megaphone },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition ${
                activeTab === tab.id
                  ? 'border-brand-700 text-brand-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="card p-6 lg:col-span-2">
            <h2 className="text-lg font-bold text-slate-900">About This Organization</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-600">
              {club.description}
            </p>
            <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">Club Lead</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{club.adminName || 'Unassigned'}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">Established</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{formatDate(club.createdAt)}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">Join Policy</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {club.requiresApproval ? 'Admin Approval' : 'Open Instant Join'}
                </p>
              </div>
            </div>
          </div>

          <div className="card p-6">
            <h2 className="mb-3 text-lg font-bold text-slate-900">Upcoming Events</h2>
            {events.slice(0, 3).length === 0 ? (
              <p className="text-sm text-slate-500">No events scheduled yet.</p>
            ) : (
              <div className="space-y-3">
                {events.slice(0, 3).map((ev) => (
                  <Link
                    key={ev.id}
                    to={`/events/${ev.id}`}
                    className="block rounded-xl border border-slate-100 p-3 transition hover:border-slate-200 hover:bg-slate-50"
                  >
                    <p className="text-sm font-semibold text-slate-900">{ev.title}</p>
                    <p className="mt-1 text-xs text-slate-500">{formatDateTime(ev.startTime)}</p>
                    <p className="mt-1 text-xs font-medium text-brand-700">
                      {ev.registeredCount}/{ev.capacity} registered
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'members' && (
        <div className="card overflow-hidden">
          {members.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No members yet"
              description="Be the first student to join this organization."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Member</th>
                    <th className="px-5 py-3 font-semibold">Department</th>
                    <th className="px-5 py-3 font-semibold">Role</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 font-semibold">Joined</th>
                    {club.canManage && <th className="px-5 py-3 text-right font-semibold">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {members.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar name={m.fullName} color={m.avatarColor} size="sm" />
                          <div>
                            <p className="font-semibold text-slate-900">{m.fullName}</p>
                            <p className="text-xs text-slate-500">{m.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">{m.department}</td>
                      <td className="px-5 py-3.5">
                        <Badge tone={statusTone(m.role)}>{m.role}</Badge>
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge tone={statusTone(m.status)}>{m.status}</Badge>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">{formatDate(m.joinedAt)}</td>
                      {club.canManage && (
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            {m.status === 'pending' && (
                              <>
                                <button
                                  onClick={() => updateMember(m.id, { status: 'approved' })}
                                  className="rounded-lg p-1.5 text-teal-600 hover:bg-teal-50"
                                  title="Approve"
                                >
                                  <UserCheck className="h-4 w-4" />
                                </button>
                                <button
                                  onClick={() => updateMember(m.id, { status: 'rejected' })}
                                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                                  title="Reject"
                                >
                                  <UserX className="h-4 w-4" />
                                </button>
                              </>
                            )}
                            {m.status === 'approved' && (
                              <button
                                onClick={() =>
                                  updateMember(m.id, { role: m.role === 'officer' ? 'member' : 'officer' })
                                }
                                className="rounded-lg p-1.5 text-violet-600 hover:bg-violet-50"
                                title={m.role === 'officer' ? 'Demote to member' : 'Promote to officer'}
                              >
                                <Shield className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              onClick={() => removeMember(m.id, m.fullName)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Remove member"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'events' && (
        <div className="space-y-4">
          {club.canManage && (
            <div className="flex justify-end">
              <button onClick={() => setEventModalOpen(true)} className="btn-primary">
                <Plus className="h-4 w-4" /> Schedule Club Event
              </button>
            </div>
          )}
          {events.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No events yet"
              description="Check back soon for upcoming workshops and gatherings."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {events.map((ev) => (
                <Link
                  key={ev.id}
                  to={`/events/${ev.id}`}
                  className="card p-5 transition hover:border-slate-300"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Badge tone={statusTone(ev.status)}>{ev.status}</Badge>
                    <span className="text-xs font-medium text-slate-500">{ev.category}</span>
                  </div>
                  <h3 className="mt-3 text-base font-bold text-slate-900">{ev.title}</h3>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">{ev.description}</p>
                  <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                    <span>{formatDateTime(ev.startTime)}</span>
                    <span className="font-semibold text-brand-700">
                      {ev.registeredCount}/{ev.capacity} seats
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'announcements' && (
        <div className="space-y-4">
          {club.canManage && (
            <div className="flex justify-end">
              <button onClick={() => setAnnModalOpen(true)} className="btn-primary">
                <Plus className="h-4 w-4" /> Post Club Announcement
              </button>
            </div>
          )}
          {announcements.length === 0 ? (
            <EmptyState
              icon={Megaphone}
              title="No announcements yet"
              description="Updates from club leadership will appear here."
            />
          ) : (
            <div className="space-y-3">
              {announcements.map((a) => (
                <div key={a.id} className="card p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={statusTone(a.priority)}>{a.priority}</Badge>
                    {a.isPinned && <Badge tone="indigo">Pinned</Badge>}
                    <span className="ml-auto text-xs text-slate-400">
                      {a.authorName} · {formatRelative(a.createdAt)}
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-bold text-slate-900">{a.title}</h3>
                  <p className="mt-1.5 whitespace-pre-line text-sm text-slate-600">{a.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ClubFormModal
        open={editClubOpen}
        onClose={() => setEditClubOpen(false)}
        onSaved={load}
        initialClub={club}
      />
      <EventFormModal
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        onSaved={load}
        clubs={[club]}
        defaultClubId={club.id}
      />
      <AnnouncementFormModal
        open={annModalOpen}
        onClose={() => setAnnModalOpen(false)}
        onSaved={load}
        clubs={[club]}
        defaultClubId={club.id}
      />
    </div>
  );
}
