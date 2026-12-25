import React, { useState, useEffect } from 'react';
import { Modal } from './ui';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import type { Announcement, Club } from '../types';

export function AnnouncementFormModal({
  open,
  onClose,
  onSaved,
  clubs,
  initialAnnouncement,
  defaultClubId,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  clubs: Club[];
  initialAnnouncement?: Announcement | null;
  defaultClubId?: string;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const isSuper = user?.role === 'super_admin';

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [priority, setPriority] = useState<'normal' | 'important' | 'urgent'>('normal');
  const [scope, setScope] = useState<'campus' | 'club'>(isSuper ? 'campus' : 'club');
  const [clubId, setClubId] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialAnnouncement) {
      setTitle(initialAnnouncement.title);
      setContent(initialAnnouncement.content);
      setPriority(initialAnnouncement.priority);
      setScope(initialAnnouncement.scope);
      setClubId(initialAnnouncement.clubId || '');
      setIsPinned(initialAnnouncement.isPinned);
    } else {
      setTitle('');
      setContent('');
      setPriority('normal');
      setScope(defaultClubId ? 'club' : isSuper ? 'campus' : 'club');
      setClubId(defaultClubId || clubs[0]?.id || '');
      setIsPinned(false);
    }
    setError('');
  }, [open, initialAnnouncement, clubs, defaultClubId, isSuper]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (initialAnnouncement) {
        await api(`/announcements/${initialAnnouncement.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ title, content, priority, isPinned }),
        });
        toast.success('Announcement updated.');
      } else {
        await api('/announcements', {
          method: 'POST',
          body: JSON.stringify({
            title,
            content,
            priority,
            scope,
            clubId: scope === 'club' ? clubId : null,
            isPinned,
          }),
        });
        toast.success('Announcement published and notifications delivered.');
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish announcement.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialAnnouncement ? 'Edit Announcement' : 'Publish Announcement'}
      subtitle="Recipients automatically receive an in-app notification."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="label">Title</label>
          <input
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            minLength={3}
            placeholder="e.g. Updated Room for Tonight's Workshop"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Priority</label>
            <select
              className="input"
              value={priority}
              onChange={(e) => setPriority(e.target.value as 'normal' | 'important' | 'urgent')}
            >
              <option value="normal">Normal</option>
              <option value="important">Important</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          {!initialAnnouncement && (
            <div>
              <label className="label">Audience Scope</label>
              <select
                className="input"
                value={scope}
                onChange={(e) => setScope(e.target.value as 'campus' | 'club')}
              >
                {isSuper && <option value="campus">All Campus Users</option>}
                <option value="club">Specific Club Members</option>
              </select>
            </div>
          )}
        </div>

        {!initialAnnouncement && scope === 'club' && (
          <div>
            <label className="label">Target Club</label>
            <select className="input" value={clubId} onChange={(e) => setClubId(e.target.value)} required>
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="label">Message</label>
          <textarea
            className="input min-h-[120px] resize-y"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required
            minLength={10}
            placeholder="Write the full announcement details..."
          />
        </div>

        <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm">
          <input
            type="checkbox"
            checked={isPinned}
            onChange={(e) => setIsPinned(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
          />
          <span className="text-slate-700">Pin this announcement to the top of the feed</span>
        </label>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || (!initialAnnouncement && scope === 'club' && !clubId)}
            className="btn-primary"
          >
            {submitting ? 'Publishing...' : initialAnnouncement ? 'Save Changes' : 'Publish'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
