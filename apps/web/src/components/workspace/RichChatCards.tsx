'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Plus,
  Flame,
  Star,
  Clock,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Pencil,
} from 'lucide-react';
import { UserProfile } from '@/components/auth/AuthPanel';
import { OrderData } from '@/components/CartPanel';
import { DishIcon } from '@/components/ui/DishIcon';

export interface DishCardItem {
  id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  rating: number;
  estimated_eta_minutes?: number;
  blocked_reason?: string | null;
}

export function DishSuggestionGrid({
  restaurantName,
  dishes,
  onAddDish,
}: {
  restaurantName: string;
  dishes: DishCardItem[];
  onAddDish: (dishId: string, dishName: string) => Promise<void>;
}) {
  const [addingId, setAddingId] = useState<string | null>(null);
  const visible = dishes.slice(0, 6);

  if (visible.length === 0) return null;

  return (
    <div className="my-2 grid gap-2 sm:grid-cols-2">
      {visible.map((d) => {
        const blocked = Boolean(d.blocked_reason);
        return (
          <div
            key={d.id}
            className={`flex flex-col justify-between rounded-xl border p-3 text-xs ${
              blocked
                ? 'border-[var(--border)] bg-[var(--bg)] opacity-70'
                : 'border-[var(--border)] bg-[var(--surface)]'
            }`}
          >
            <div>
              <div className="flex items-start gap-2.5">
                <DishIcon name={d.name} size={40} blocked={blocked} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                          d.veg_type === 'veg'
                            ? 'bg-emerald-400'
                            : d.veg_type === 'egg'
                              ? 'bg-amber-400'
                              : 'bg-red-400'
                        }`}
                        title={d.veg_type}
                      />
                      <span className="truncate font-semibold text-[var(--fg)]">{d.name}</span>
                    </div>
                    <span className="shrink-0 font-mono font-bold text-[var(--fg)]">
                      ₹{d.price}
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-[var(--fg-muted)]">
                    <span>{restaurantName}</span>
                    <span className="inline-flex items-center gap-0.5">
                      <Star className="h-2.5 w-2.5" />
                      {d.rating}
                    </span>
                    {d.estimated_eta_minutes && (
                      <span className="inline-flex items-center gap-0.5">
                        <Clock className="h-2.5 w-2.5" />
                        {d.estimated_eta_minutes}m
                      </span>
                    )}
                    {d.spice_level > 0 && (
                      <span
                        className="inline-flex items-center"
                        title={`Spice ${d.spice_level}/5`}
                      >
                        {Array.from({ length: Math.min(5, d.spice_level) }).map((_, i) => (
                          <Flame key={i} className="h-2.5 w-2.5 text-orange-400" />
                        ))}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-2.5">
              {blocked ? (
                <div className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2 py-1 text-[10px] text-red-300">
                  <ShieldAlert className="h-3 w-3 shrink-0" />
                  <span>Blocked for you: {d.blocked_reason?.split(':')[1]?.trim() ?? d.blocked_reason}</span>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={addingId === d.id}
                  onClick={async () => {
                    setAddingId(d.id);
                    try {
                      await onAddDish(d.id, d.name);
                    } finally {
                      setAddingId(null);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-fg)] transition hover:opacity-90 disabled:opacity-50"
                >
                  <Plus className="h-3 w-3" />
                  {addingId === d.id ? 'Adding...' : 'Add'}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function OrderPreviewCard({
  preview,
  profile,
  activeBudget,
  onConfirm,
  onEdit,
  disabled,
}: {
  preview: any;
  profile: UserProfile;
  activeBudget?: number | null;
  onConfirm: (highValueConfirmed: boolean) => void;
  onEdit: () => void;
  disabled?: boolean;
}) {
  const [hvChecked, setHvChecked] = useState(false);
  const needsHv = Boolean(
    preview.requires_high_value_confirmation ?? preview.requiresExtraConfirm,
  );
  const guardrailLabel = [
    profile.diet,
    profile.allergens.length > 0 ? `No ${profile.allergens.join(', ')}` : null,
    activeBudget ? `Within ₹${activeBudget}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="my-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-4 text-xs shadow-md"
    >
      <div className="mb-2.5 flex items-center justify-between">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
            Order Preview
          </div>
          <div className="text-sm font-bold text-[var(--fg)]">
            {preview.restaurant?.name} ({preview.restaurant?.city})
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 font-mono text-[11px] text-[var(--fg)]">
          <Clock className="h-3 w-3" />
          {preview.estimatedEtaMinutes} mins
        </span>
      </div>

      <div className="space-y-1.5 border-y border-[var(--border)] py-2">
        {(preview.items ?? []).map((item: any) => (
          <div key={item.dish_id} className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <DishIcon name={item.name} size={24} />
              <span className="truncate text-[var(--fg)]">
                {item.quantity}× {item.name}
              </span>
            </div>
            <span className="shrink-0 font-mono text-[var(--fg)]">₹{item.lineTotal}</span>
          </div>
        ))}
      </div>

      <div className="mt-2.5 flex items-center justify-between text-sm font-bold text-[var(--fg)]">
        <span>Total</span>
        <span className="font-mono">₹{preview.totalAmount}</span>
      </div>

      <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-[var(--fg-muted)]">
        <ShieldCheck className="h-3.5 w-3.5 text-[var(--fg)]" />
        <span>Active guardrails: {guardrailLabel}</span>
      </div>

      {needsHv && (
        <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
          <input
            type="checkbox"
            checked={hvChecked}
            onChange={(e) => setHvChecked(e.target.checked)}
            className="mt-0.5 accent-amber-400"
          />
          <span>
            <strong className="inline-flex items-center gap-1">
              <AlertTriangle className="h-3 w-3" /> High-value confirmation (&gt; ₹2,000):
            </strong>{' '}
            I explicitly confirm placing this ₹{preview.totalAmount} order.
          </span>
        </label>
      )}

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={onEdit}
          disabled={disabled}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium text-[var(--fg)] hover:border-[var(--border-strong)]"
        >
          <Pencil className="h-3.5 w-3.5" />
          Edit
        </button>
        <button
          type="button"
          disabled={disabled || (needsHv && !hvChecked)}
          onClick={() => onConfirm(hvChecked)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90 disabled:opacity-40"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          Confirm Order (₹{preview.totalAmount})
        </button>
      </div>
    </motion.div>
  );
}

const ORDER_STEPS = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export function OrderPlacedCard({
  order,
  liveOrder,
}: {
  order: any;
  liveOrder?: OrderData;
}) {
  const current = liveOrder ?? order;
  const status = current?.status ?? 'PLACED';
  const stepIdx = ORDER_STEPS.indexOf(status);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      className="my-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-4 text-xs shadow-md"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <motion.div
            initial={{ scale: 0.5 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400"
          >
            <CheckCircle2 className="h-4 w-4" />
          </motion.div>
          <div>
            <div className="font-semibold text-[var(--fg)]">Order Confirmed</div>
            <div className="font-mono text-[10px] text-[var(--fg-muted)]">
              ID: {current?.id}
            </div>
          </div>
        </div>
        <span className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-fg)]">
          {status.replace(/_/g, ' ')}
        </span>
      </div>

      {Array.isArray(current?.items) && current.items.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {current.items.slice(0, 3).map((item: any) => (
            <div
              key={item.dish_id ?? item.name}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[11px] text-[var(--fg)]"
            >
              <DishIcon name={item.name} size={24} />
              <span>
                {item.quantity}× {item.name}
              </span>
            </div>
          ))}
        </div>
      )}

      {status !== 'CANCELLED' && (
        <div className="mt-3 grid grid-cols-5 gap-1">
          {ORDER_STEPS.map((s, idx) => (
            <div key={s} className="space-y-1">
              <div
                className={`h-1.5 rounded-full transition-colors ${
                  idx <= stepIdx ? 'bg-emerald-400' : 'bg-[var(--border)]'
                }`}
              />
              <div className="truncate text-[9px] text-[var(--fg-muted)]">
                {s.replace(/_/g, ' ')}
              </div>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
}
