import React, { useState, useEffect } from 'react';
import { Modal } from './ui';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import type { Club, User } from '../types';

const CATEGORIES = [
  'Technology',
  'Arts & Culture',
  'Sports & Wellness',
  'Academic',
  'Service & Sustainability',
  'Business & Leadership',
  'Media & Journalism',
];

const COLORS = ['#4338CA', '#0D9488', '#DB2777', '#7C3AED', '#EA580C', '#16A34A', '#2563EB', '#E11D48'];

export function ClubFormModal({
  open,
  onClose,
  onSaved,
  initialClub,
  admins,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  initialClub?: Club | null;
  admins?: User[];
}) {
  const { user } = useAuth();
  const toast = useToast();
  const isSuper = user?.role === 'super_admin';

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [location, setLocation] = useState('Student Union');
  const [meetingSchedule, setMeetingSchedule] = useState('Weekly');
  const [contactEmail, setContactEmail] = useState('');
  const [logoColor, setLogoColor] = useState(COLORS[0]);
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [status, setStatus] = useState<'active' | 'pending' | 'archived'>('active');
  const [adminId, setAdminId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialClub) {
      setName(initialClub.name);
      setDescription(initialClub.description);
      setCategory(initialClub.category);
      setLocation(initialClub.location);
      setMeetingSchedule(initialClub.meetingSchedule);
      setContactEmail(initialClub.contactEmail || '');
      setLogoColor(initialClub.logoColor || COLORS[0]);
      setRequiresApproval(initialClub.requiresApproval);
      setStatus(initialClub.status);
      setAdminId(initialClub.adminId || '');
    } else {
      setName('');
      setDescription('');
      setCategory(CATEGORIES[0]);
      setLocation('Student Union');
      setMeetingSchedule('Wednesdays, 6:00 PM');
      setContactEmail(user?.email || '');
      setLogoColor(COLORS[0]);
      setRequiresApproval(false);
      setStatus(isSuper ? 'active' : 'pending');
      setAdminId(user?.id || '');
    }
    setError('');
  }, [open, initialClub, user, isSuper]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        name,
        description,
        category,
        location,
        meetingSchedule,
        contactEmail,
        logoColor,
        requiresApproval,
        ...(isSuper ? { status, adminId: adminId || null } : {}),
      };
      if (initialClub) {
        await api(`/clubs/${initialClub.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        toast.success('Club updated successfully.');
      } else {
        await api('/clubs', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success(
          isSuper ? 'Club created and published.' : 'Club submitted for super admin approval.'
        );
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save club.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialClub ? 'Edit Club' : 'Create New Club'}
      subtitle={
        !initialClub && !isSuper
          ? 'New clubs are reviewed by a super administrator before going live.'
          : 'Configure club details, meeting schedule, and membership policy.'
      }
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="label">Club Name</label>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            minLength={3}
            placeholder="e.g. Quantum Computing Society"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Category</label>
            <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Contact Email</label>
            <input
              type="email"
              className="input"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="club@campusconnect.edu"
            />
          </div>
        </div>

        <div>
          <label className="label">Description</label>
          <textarea
            className="input min-h-[100px] resize-y"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
            minLength={10}
            placeholder="Describe what your club builds, hosts, and welcomes students to do..."
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Meeting Location</label>
            <input
              className="input"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label">Schedule</label>
            <input
              className="input"
              value={meetingSchedule}
              onChange={(e) => setMeetingSchedule(e.target.value)}
              required
            />
          </div>
        </div>

        <div>
          <label className="label">Brand Color</label>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setLogoColor(hex)}
                className={`h-8 w-8 rounded-full transition ${
                  logoColor === hex ? 'ring-2 ring-slate-900 ring-offset-2' : 'opacity-80 hover:opacity-100'
                }`}
                style={{ backgroundColor: hex }}
                aria-label={`Select color ${hex}`}
              />
            ))}
          </div>
        </div>

        {isSuper && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Status</label>
              <select
                className="input"
                value={status}
                onChange={(e) => setStatus(e.target.value as 'active' | 'pending' | 'archived')}
              >
                <option value="active">Active</option>
                <option value="pending">Pending Approval</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            {admins && admins.length > 0 && (
              <div>
                <label className="label">Assigned Admin</label>
                <select
                  className="input"
                  value={adminId}
                  onChange={(e) => setAdminId(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {admins.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.fullName} ({a.role === 'super_admin' ? 'Super' : 'Club Admin'})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm">
          <input
            type="checkbox"
            checked={requiresApproval}
            onChange={(e) => setRequiresApproval(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
          />
          <span className="text-slate-700">
            Require admin approval for new membership requests
          </span>
        </label>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={submitting} className="btn-primary">
            {submitting ? 'Saving...' : initialClub ? 'Save Changes' : 'Create Club'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
