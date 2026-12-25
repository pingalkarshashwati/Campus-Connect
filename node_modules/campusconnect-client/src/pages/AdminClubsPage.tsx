import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, CheckCircle2, Archive, Trash2, Edit3 } from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { PageHeader, Badge, statusTone, ErrorState } from '../components/ui';
import { ClubFormModal } from '../components/ClubFormModal';
import type { Club, User } from '../types';

export function AdminClubsPage() {
  const toast = useToast();
  const [clubs, setClubs] = useState<Club[]>([]);
  const [admins, setAdmins] = useState<User[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Club | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = statusFilter !== 'all' ? `?status=${statusFilter}&managed=true` : '?managed=true';
      const [clubsRes, usersRes] = await Promise.all([
        api<{ clubs: Club[] }>(`/clubs${qs}`),
        api<{ users: User[] }>('/users'),
      ]);
      setClubs(clubsRes.clubs);
      setAdmins(usersRes.users.filter((u) => u.role === 'club_admin' || u.role === 'super_admin'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load clubs.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (club: Club, status: 'active' | 'archived') => {
    try {
      await api(`/clubs/${club.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast.success(status === 'active' ? `Activated "${club.name}".` : `Archived "${club.name}".`);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDelete = async (club: Club) => {
    if (!confirm(`Permanently delete "${club.name}" and all of its events and memberships?`)) return;
    try {
      await api(`/clubs/${club.id}`, { method: 'DELETE' });
      toast.success(`Deleted "${club.name}".`);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div>
      <PageHeader
        title="Club Governance"
        description="Approve pending clubs, assign administrators, archive inactive organizations, and manage listings."
        actions={
          <button
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" />
            New Club
          </button>
        }
      />

      <div className="mb-5 flex flex-wrap gap-2">
        {['all', 'pending', 'active', 'archived'].map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium capitalize transition ${
              statusFilter === st
                ? 'bg-brand-700 text-white shadow-sm'
                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : loading ? (
        <div className="card h-72 animate-pulse bg-slate-100" />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Club</th>
                  <th className="px-5 py-3 font-semibold">Category</th>
                  <th className="px-5 py-3 font-semibold">Club Admin</th>
                  <th className="px-5 py-3 text-center font-semibold">Members</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clubs.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <Link to={`/clubs/${c.id}`} className="flex items-center gap-3 font-semibold text-slate-900 hover:text-brand-700">
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                          style={{ backgroundColor: c.logoColor }}
                        >
                          {c.name.slice(0, 2).toUpperCase()}
                        </span>
                        {c.name}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{c.category}</td>
                    <td className="px-5 py-3.5 text-slate-600">{c.adminName || 'Unassigned'}</td>
                    <td className="px-5 py-3.5 text-center tabular-nums text-slate-700">{c.memberCount}</td>
                    <td className="px-5 py-3.5">
                      <Badge tone={statusTone(c.status)}>{c.status}</Badge>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {c.status !== 'active' && (
                          <button
                            onClick={() => setStatus(c, 'active')}
                            className="btn bg-teal-50 px-2.5 py-1 text-xs text-teal-700 hover:bg-teal-100"
                            title="Approve / Activate"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Activate
                          </button>
                        )}
                        {c.status === 'active' && (
                          <button
                            onClick={() => setStatus(c, 'archived')}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-amber-50 hover:text-amber-700"
                            title="Archive"
                          >
                            <Archive className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setEditing(c);
                            setModalOpen(true);
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          title="Edit"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(c)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ClubFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={load}
        initialClub={editing}
        admins={admins}
      />
    </div>
  );
}
