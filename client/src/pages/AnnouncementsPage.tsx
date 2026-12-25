import { useState, useEffect, useCallback } from 'react';
import { Megaphone, Plus, Pin, Edit3, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatRelative } from '../lib/format';
import { PageHeader, Badge, statusTone, EmptyState, ErrorState } from '../components/ui';
import { AnnouncementFormModal } from '../components/AnnouncementFormModal';
import type { Announcement, Club } from '../types';

export function AnnouncementsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const canCreate = user?.role === 'club_admin' || user?.role === 'super_admin';

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [managedClubs, setManagedClubs] = useState<Club[]>([]);
  const [scope, setScope] = useState<'all' | 'campus' | 'club'>('all');
  const [priority, setPriority] = useState<'all' | 'normal' | 'important' | 'urgent'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (scope !== 'all') qs.set('scope', scope);
      if (priority !== 'all') qs.set('priority', priority);
      const data = await api<{ announcements: Announcement[] }>(`/announcements?${qs.toString()}`);
      setAnnouncements(data.announcements);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load announcements.');
    } finally {
      setLoading(false);
    }
  }, [scope, priority]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!canCreate) return;
    api<{ clubs: Club[] }>('/clubs?managed=true')
      .then((d) => setManagedClubs(d.clubs))
      .catch(() => {});
  }, [canCreate]);

  const canModify = (a: Announcement) => {
    if (user?.role === 'super_admin') return true;
    if (user?.role === 'club_admin' && a.scope === 'club' && a.clubId) {
      return managedClubs.some((c) => c.id === a.clubId);
    }
    return false;
  };

  const handleDelete = async (a: Announcement) => {
    if (!confirm(`Delete announcement "${a.title}"?`)) return;
    try {
      await api(`/announcements/${a.id}`, { method: 'DELETE' });
      toast.info('Announcement deleted.');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div>
      <PageHeader
        title="Announcements"
        description="Official campus notices and updates from the clubs you belong to."
        actions={
          canCreate && (
            <button
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" />
              Post Announcement
            </button>
          )
        }
      />

      <div className="card mb-6 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: 'All Updates' },
            { id: 'campus', label: 'Campus-Wide' },
            { id: 'club', label: 'Club Updates' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setScope(t.id as typeof scope)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                scope === t.id ? 'bg-brand-700 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <select
          className="input sm:w-44"
          value={priority}
          onChange={(e) => setPriority(e.target.value as typeof priority)}
        >
          <option value="all">All Priorities</option>
          <option value="urgent">Urgent</option>
          <option value="important">Important</option>
          <option value="normal">Normal</option>
        </select>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : loading ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card h-32 animate-pulse bg-slate-100" />
          ))}
        </div>
      ) : announcements.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No announcements found"
          description="You are all caught up on campus and club updates."
        />
      ) : (
        <div className="space-y-4">
          {announcements.map((a) => (
            <article
              key={a.id}
              className={`card p-6 transition ${
                a.isPinned ? 'border-brand-200 bg-brand-50/20' : ''
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={statusTone(a.priority)}>{a.priority}</Badge>
                  <Badge tone={a.scope === 'campus' ? 'indigo' : 'slate'}>
                    {a.scope === 'campus' ? 'Campus-Wide' : a.clubName || 'Club'}
                  </Badge>
                  {a.isPinned && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
                      <Pin className="h-3.5 w-3.5" /> Pinned
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400">
                    {a.authorName} · {formatRelative(a.createdAt)}
                  </span>
                  {canModify(a) && (
                    <>
                      <button
                        onClick={() => {
                          setEditing(a);
                          setModalOpen(true);
                        }}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        title="Edit announcement"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(a)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Delete announcement"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <h2 className="mt-3 text-lg font-bold text-slate-900">{a.title}</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                {a.content}
              </p>
            </article>
          ))}
        </div>
      )}

      <AnnouncementFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={load}
        clubs={managedClubs}
        initialAnnouncement={editing}
      />
    </div>
  );
}
