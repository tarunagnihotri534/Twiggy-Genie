'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Leaf, Drumstick, Sparkles, Egg, Check } from 'lucide-react';

export const CITIES = [
  'Bengaluru',
  'Mumbai',
  'Delhi',
  'Hyderabad',
  'Pune',
  'Chennai',
] as const;

export const DIET_OPTIONS = [
  { id: 'veg', label: 'Veg', hint: 'Pure vegetarian', icon: Leaf },
  { id: 'nonveg', label: 'Non-veg', hint: 'All dishes', icon: Drumstick },
  { id: 'jain', label: 'Jain', hint: 'No root veg', icon: Sparkles },
  { id: 'eggetarian', label: 'Eggetarian', hint: 'Veg + egg', icon: Egg },
] as const;

export const ALLERGEN_OPTIONS = [
  'peanut',
  'dairy',
  'gluten',
  'tree_nut',
  'soy',
  'egg',
  'shellfish',
] as const;

export interface ProfileDraft {
  city: string;
  diet: string;
  allergens: string[];
  defaultBudget: number;
}

interface ProfileFieldsProps {
  value: ProfileDraft;
  onChange: (next: ProfileDraft) => void;
  idPrefix?: string;
}

export function ProfileFields({
  value,
  onChange,
  idPrefix = 'profile',
}: ProfileFieldsProps) {
  const toggleAllergen = (a: string) => {
    const exists = value.allergens.includes(a);
    onChange({
      ...value,
      allergens: exists
        ? value.allergens.filter((x) => x !== a)
        : [...value.allergens, a],
    });
  };

  return (
    <div className="space-y-4">
      {/* City */}
      <div>
        <label
          htmlFor={`${idPrefix}-city`}
          className="mb-1.5 block text-xs font-medium text-[var(--fg-muted)]"
        >
          Delivery City
        </label>
        <select
          id={`${idPrefix}-city`}
          value={value.city}
          onChange={(e) => onChange({ ...value, city: e.target.value })}
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-xs text-[var(--fg)] outline-none transition focus:border-[var(--accent)]"
        >
          {CITIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Diet Cards */}
      <div>
        <span className="mb-1.5 block text-xs font-medium text-[var(--fg-muted)]">
          Dietary Preference
        </span>
        <div
          role="radiogroup"
          aria-label="Dietary Preference"
          className="grid grid-cols-2 gap-2"
        >
          {DIET_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const selected = value.diet === opt.id;
            return (
              <motion.button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={selected}
                whileTap={{ scale: 0.98 }}
                onClick={() => onChange({ ...value, diet: opt.id })}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--border-strong)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold leading-tight">
                    {opt.label}
                  </div>
                  <div
                    className={`text-[10px] leading-tight ${
                      selected
                        ? 'text-[var(--accent-fg)]/75'
                        : 'text-[var(--fg-subtle)]'
                    }`}
                  >
                    {opt.hint}
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Allergen Chips */}
      <div>
        <span className="mb-1.5 block text-xs font-medium text-[var(--fg-muted)]">
          Allergens to Block
        </span>
        <div className="flex flex-wrap gap-1.5">
          {ALLERGEN_OPTIONS.map((a) => {
            const active = value.allergens.includes(a);
            return (
              <motion.button
                key={a}
                type="button"
                aria-pressed={active}
                whileTap={{ scale: 0.95 }}
                onClick={() => toggleAllergen(a)}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]'
                }`}
              >
                {active && <Check className="h-3 w-3" />}
                {a.replace('_', ' ')}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Budget Slider + Number Input */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label
            htmlFor={`${idPrefix}-budget`}
            className="text-xs font-medium text-[var(--fg-muted)]"
          >
            Default Budget (₹)
          </label>
          <div className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1">
            <span className="text-xs text-[var(--fg-muted)]">₹</span>
            <input
              id={`${idPrefix}-budget`}
              type="number"
              min={100}
              max={5000}
              step={50}
              value={value.defaultBudget}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (!Number.isNaN(n)) {
                  onChange({
                    ...value,
                    defaultBudget: Math.max(50, Math.min(5000, n)),
                  });
                }
              }}
              className="w-14 bg-transparent text-right font-mono text-xs font-semibold text-[var(--fg)] outline-none"
            />
          </div>
        </div>
        <input
          type="range"
          aria-label="Default Budget Slider"
          min={100}
          max={3000}
          step={50}
          value={Math.min(3000, value.defaultBudget)}
          onChange={(e) =>
            onChange({ ...value, defaultBudget: Number(e.target.value) })
          }
          className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[var(--border)] accent-[var(--accent)]"
        />
        <div className="mt-1 flex justify-between text-[10px] text-[var(--fg-subtle)]">
          <span>₹100</span>
          <span>₹1,500</span>
          <span>₹3,000+</span>
        </div>
      </div>
    </div>
  );
}
