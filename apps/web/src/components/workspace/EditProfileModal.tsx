'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { X, Loader2 } from 'lucide-react';
import { ProfileFields, ProfileDraft } from '@/components/auth/ProfileFields';
import { GuardrailPreviewCard } from '@/components/auth/GuardrailPreviewCard';
import { UserProfile } from '@/components/auth/AuthPanel';

interface EditProfileModalProps {
  apiUrl: string;
  token: string;
  profile: UserProfile;
  onSaved: (updated: UserProfile) => void;
  onClose: () => void;
}

export function EditProfileModal({
  apiUrl,
  token,
  profile,
  onSaved,
  onClose,
}: EditProfileModalProps) {
  const [name, setName] = useState(profile.name ?? '');
  const [draft, setDraft] = useState<ProfileDraft>({
    city: profile.city,
    diet: profile.diet,
    allergens: profile.allergens ?? [],
    defaultBudget: profile.defaultBudget ?? 500,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`${apiUrl}/api/auth/profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          city: draft.city,
          diet: draft.diet,
          allergens: draft.allergens,
          defaultBudget: draft.defaultBudget,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to update profile');

      const cleanName = name.trim() || profile.name || 'Guest';
      if (profile.email) {
        localStorage.setItem(`twiggy_name_${profile.email.toLowerCase()}`, cleanName);
      }
      onSaved({ ...data.user, name: cleanName });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit Profile"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--fg)]">
            Edit Guardrail Profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label
              htmlFor="edit-name"
              className="mb-1 block text-xs font-medium text-[var(--fg-muted)]"
            >
              Display Name
            </label>
            <input
              id="edit-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--fg)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <ProfileFields value={draft} onChange={setDraft} idPrefix="edit" />
          <GuardrailPreviewCard profile={draft} />

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-400">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-2 text-xs font-medium text-[var(--fg)] hover:border-[var(--border-strong)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
