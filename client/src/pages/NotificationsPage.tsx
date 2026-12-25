import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Trash2,
  CalendarDays,
  Megaphone,
  Users,
  Ticket,
  Info,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatRelative } from '../lib/format';
import { PageHeader, EmptyState, ErrorState } from '../components/ui';
import type { NotificationItem } from '../types';

function typeIcon(type: NotificationItem['type']) {
  switch (type) {
    case 'event':
      return CalendarDays;
    case 'announcement':
      return Megaphone;
    case 'club':
      return Users;
    case 'registration':
      return Ticket;
    default:
      return Info;
  }
}

export function NotificationsPage() {
  const { setUnreadCount } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api<{ notifications: NotificationItem[]; unreadCount: number }>(
        `/notifications?unreadOnly=${filter === 'unread'}`
      );
      setItems(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [filter, setUnreadCount]);

  useEffect(() => {
    load();
  }, [load]);

  const markRead = async (n: NotificationItem, go = false) => {
    if (!n.isRead) {
      try {
        const res = await api<{ unreadCount: number }>(`/notifications/${n.id}/read`, {
          method: 'PATCH',
        });
        setUnreadCount(res.unreadCount);
        setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
      } catch {
        // ignore
      }
    }
    if (go && n.linkUrl) {
      navigate(n.linkUrl);
    }
  };

  const markAllRead = async () => {
    try {
      await api('/notifications/read-all', { method: 'PATCH' });
      setUnreadCount(0);
      setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
      toast.success('All notifications marked as read.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const remove = async (id: string) => {
    try {
      await api(`/notifications/${id}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((x) => x.id !== id));
      toast.info('Notification removed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Stay informed on event reminders, club approvals, and campus announcements."
        actions={
          <button onClick={markAllRead} className="btn-secondary">
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </button>
        }
      />

      <div className="mb-5 flex gap-2">
        {[
          { id: 'all', label: 'All Notifications' },
          { id: 'unread', label: 'Unread Only' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setFilter(t.id as typeof filter)}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              filter === t.id
                ? 'bg-brand-700 text-white shadow-sm'
                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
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
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="card h-20 animate-pulse bg-slate-100" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={filter === 'unread' ? 'No unread notifications' : 'Your inbox is clear'}
          description="New alerts from clubs and events will appear here automatically."
        />
      ) : (
        <div className="card divide-y divide-slate-100 overflow-hidden">
          {items.map((n) => {
            const Icon = typeIcon(n.type);
            return (
              <div
                key={n.id}
                className={`flex items-start gap-4 p-4 transition sm:px-6 ${
                  n.isRead ? 'bg-white' : 'bg-brand-50/40'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    n.isRead ? 'bg-slate-100 text-slate-500' : 'bg-brand-100 text-brand-700'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>

                <button
                  onClick={() => markRead(n, Boolean(n.linkUrl))}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {!n.isRead && <span className="h-2 w-2 rounded-full bg-brand-600" />}
                    <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                    <span className="text-xs text-slate-400">{formatRelative(n.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{n.message}</p>
                </button>

                <button
                  onClick={() => remove(n.id)}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                  aria-label="Delete notification"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
