import React, { useState, useEffect } from 'react';
import { Modal } from './ui';
import { api } from '../lib/api';
import { toLocalDatetimeInput } from '../lib/format';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import type { CampusEvent, Club } from '../types';

const EVENT_CATEGORIES = ['Workshop', 'Hackathon', 'Showcase', 'Social', 'Performance', 'Sports', 'Community', 'Networking'];

export function EventFormModal({
  open,
  onClose,
  onSaved,
  clubs,
  defaultClubId,
  initialEvent,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  clubs: Club[];
  defaultClubId?: string;
  initialEvent?: CampusEvent | null;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const isSuper = user?.role === 'super_admin';

  const [clubId, setClubId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(EVENT_CATEGORIES[0]);
  const [location, setLocation] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [capacity, setCapacity] = useState(50);
  const [registrationDeadline, setRegistrationDeadline] = useState('');
  const [status, setStatus] = useState<'draft' | 'published' | 'cancelled' | 'completed'>('published');
  const [isFeatured, setIsFeatured] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialEvent) {
      setClubId(initialEvent.clubId);
      setTitle(initialEvent.title);
      setDescription(initialEvent.description);
      setCategory(initialEvent.category);
      setLocation(initialEvent.location);
      setStartTime(toLocalDatetimeInput(initialEvent.startTime));
      setEndTime(toLocalDatetimeInput(initialEvent.endTime));
      setCapacity(initialEvent.capacity);
      setRegistrationDeadline(toLocalDatetimeInput(initialEvent.registrationDeadline));
      setStatus(initialEvent.status);
      setIsFeatured(initialEvent.isFeatured);
    } else {
      const start = new Date(Date.now() + 7 * 86400000);
      start.setHours(17, 0, 0, 0);
      const end = new Date(start.getTime() + 2 * 3600000);
      setClubId(defaultClubId || clubs[0]?.id || '');
      setTitle('');
      setDescription('');
      setCategory(EVENT_CATEGORIES[0]);
      setLocation('Student Union Atrium');
      setStartTime(toLocalDatetimeInput(start.toISOString()));
      setEndTime(toLocalDatetimeInput(end.toISOString()));
      setCapacity(50);
      setRegistrationDeadline('');
      setStatus('published');
      setIsFeatured(false);
    }
    setError('');
  }, [open, initialEvent, clubs, defaultClubId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!clubId) {
      setError('Please select a host club.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        clubId,
        title,
        description,
        category,
        location,
        startTime: new Date(startTime).toISOString(),
        endTime: new Date(endTime).toISOString(),
        capacity: Number(capacity),
        registrationDeadline: registrationDeadline ? new Date(registrationDeadline).toISOString() : null,
        status,
        ...(isSuper ? { isFeatured } : {}),
      };
      if (initialEvent) {
        await api(`/events/${initialEvent.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        toast.success('Event updated successfully.');
      } else {
        await api('/events', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success('Event created successfully.');
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save event.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialEvent ? 'Edit Event' : 'Create New Event'}
      subtitle="Publish event details, seat capacity, and registration window."
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="label">Host Club</label>
          <select
            className="input"
            value={clubId}
            onChange={(e) => setClubId(e.target.value)}
            disabled={Boolean(initialEvent)}
            required
          >
            {clubs.length === 0 && <option value="">No manageable clubs available</option>}
            {clubs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">Event Title</label>
          <input
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            minLength={3}
            placeholder="e.g. Intro to System Design Night"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Category</label>
            <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
              {EVENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Location</label>
            <input
              className="input"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              required
            />
          </div>
        </div>

        <div>
          <label className="label">Description</label>
          <textarea
            className="input min-h-[96px] resize-y"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
            minLength={10}
            placeholder="Share agenda, prerequisites, and what attendees should bring..."
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Start Date & Time</label>
            <input
              type="datetime-local"
              className="input"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label">End Date & Time</label>
            <input
              type="datetime-local"
              className="input"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="label">Seat Capacity</label>
            <input
              type="number"
              min={1}
              max={10000}
              className="input"
              value={capacity}
              onChange={(e) => setCapacity(Number(e.target.value))}
              required
            />
          </div>
          <div>
            <label className="label">Status</label>
            <select
              className="input"
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as 'draft' | 'published' | 'cancelled' | 'completed')
              }
            >
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <div>
            <label className="label">RSVP Deadline</label>
            <input
              type="datetime-local"
              className="input"
              value={registrationDeadline}
              onChange={(e) => setRegistrationDeadline(e.target.value)}
            />
          </div>
        </div>

        {isSuper && (
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
            />
            <span className="text-slate-700">Feature this event at the top of campus discovery</span>
          </label>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={submitting || clubs.length === 0} className="btn-primary">
            {submitting ? 'Saving...' : initialEvent ? 'Save Changes' : 'Create Event'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
