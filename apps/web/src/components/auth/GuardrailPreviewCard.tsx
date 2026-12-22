'use client';

import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { ProfileDraft } from './ProfileFields';

const DIET_BLOCK_TEXT: Record<string, string> = {
  veg: 'non-veg or egg dishes',
  jain: 'non-veg, egg, or non-Jain dishes',
  eggetarian: 'meat or seafood dishes',
  nonveg: 'no diet restrictions',
};

export function GuardrailPreviewCard({ profile }: { profile: ProfileDraft }) {
  const blockedItems: string[] = [];
  if (profile.allergens.length > 0) {
    blockedItems.push(...profile.allergens.map((a) => a.replace('_', ' ')));
  }
  if (profile.diet !== 'nonveg') {
    blockedItems.push(DIET_BLOCK_TEXT[profile.diet] ?? profile.diet);
  }

  return (
    <div
      aria-live="polite"
      className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs"
    >
      <div className="flex items-start gap-2">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fg)]" />
        <div className="space-y-1">
          <div className="font-medium text-[var(--fg)]">
            {blockedItems.length > 0 ? (
              <>
                Genie will never show you:{' '}
                <span className="font-semibold underline decoration-[var(--border-strong)] underline-offset-2">
                  {blockedItems.join(', ')}
                </span>
              </>
            ) : (
              'Genie will show all dishes (no blocked allergens or diet filters)'
            )}
          </div>
          <div className="text-[11px] text-[var(--fg-muted)]">
            City: <span className="font-medium text-[var(--fg)]">{profile.city}</span> · Budget cap:{' '}
            <span className="font-mono font-medium text-[var(--fg)]">
              ₹{profile.defaultBudget}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
