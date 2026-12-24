'use client';

import React from 'react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import {
  Plus,
  LogOut,
  Pencil,
  Package,
  MapPin,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { UserProfile } from '@/components/auth/AuthPanel';
import { OrderData } from '@/components/CartPanel';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { DishIcon } from '@/components/ui/DishIcon';

interface LeftSidebarProps {
  profile: UserProfile;
  orders: OrderData[];
  onEditProfile: () => void;
  onNewChat: () => void;
  onLogout: () => void;
  onTrackOrderPrompt: (orderId: string) => void;
}

export function LeftSidebar({
  profile,
  orders,
  onEditProfile,
  onNewChat,
  onLogout,
  onTrackOrderPrompt,
}: LeftSidebarProps) {
  const displayName =
    profile.name?.trim() ||
    (profile.email ? profile.email.split('@')[0] : 'Guest');
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <aside className="flex h-full flex-col justify-between border-r border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="space-y-5 overflow-y-auto pr-0.5">
        {/* Brand + New Chat */}
        <div className="flex items-center justify-between">
          <BrandLogo className="h-10 w-auto" />
          <ThemeToggle className="h-8 w-8" />
        </div>

        <button
          type="button"
          onClick={onNewChat}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90"
        >
          <Plus className="h-3.5 w-3.5" />
          New Chat
        </button>

        {/* User Avatar + Name */}
        <div className="flex items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-xs font-bold text-[var(--accent-fg)]">
            {initials}
          </div>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-[var(--fg)]">
              {displayName}
            </div>
            <div className="truncate text-[10px] text-[var(--fg-muted)]">
              {profile.email ?? 'Guest session'}
            </div>
          </div>
        </div>

        {/* Profile Summary + Edit */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-xs">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
              Guardrail Profile
            </span>
            <button
              type="button"
              onClick={onEditProfile}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2 py-1 text-[10px] font-medium text-[var(--fg)] transition hover:border-[var(--border-strong)]"
            >
              <Pencil className="h-2.5 w-2.5" />
              Edit
            </button>
          </div>

          <div className="space-y-1.5 text-[11px] text-[var(--fg-muted)]">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" /> City
              </span>
              <span className="font-medium text-[var(--fg)]">{profile.city}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3 w-3" /> Diet
              </span>
              <span className="font-medium capitalize text-[var(--fg)]">
                {profile.diet}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1">
                <Wallet className="h-3 w-3" /> Budget
              </span>
              <span className="font-mono font-medium text-[var(--fg)]">
                {profile.defaultBudget ? `₹${profile.defaultBudget}` : 'No cap'}
              </span>
            </div>
            <div className="pt-1">
              <div className="mb-1 text-[10px] text-[var(--fg-subtle)]">
                Blocked allergens:
              </div>
              {profile.allergens.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {profile.allergens.map((a) => (
                    <span
                      key={a}
                      className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[10px] text-[var(--fg)]"
                    >
                      {a.replace('_', ' ')}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-[10px] text-[var(--fg-subtle)]">None</span>
              )}
            </div>
          </div>
        </div>

        {/* Past Orders */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
            <span className="inline-flex items-center gap-1">
              <Package className="h-3 w-3" /> Past Orders
            </span>
            <span className="font-mono">{orders.length}</span>
          </div>
          {orders.length === 0 ? (
            <p className="text-[11px] text-[var(--fg-subtle)]">
              No past orders yet.
            </p>
          ) : (
            <div className="space-y-1.5">
              {orders.slice(0, 6).map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onTrackOrderPrompt(o.id)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2 text-left transition hover:border-[var(--border-strong)]"
                >
                  <div className="flex items-center gap-2 text-[11px]">
                    <DishIcon name={o.items[0]?.name} size={24} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate font-medium text-[var(--fg)]">
                          {o.restaurant?.name ?? o.restaurant_id}
                        </span>
                        <span className="shrink-0 font-mono text-[var(--fg)]">
                          ₹{o.totalAmount}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[10px] text-[var(--fg-muted)]">
                        <span>{o.status.replace(/_/g, ' ')}</span>
                        <span>{o.items.length} item(s)</span>
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Logout */}
      <button
        type="button"
        onClick={onLogout}
        className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] py-2 text-xs font-medium text-[var(--fg-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
      >
        <LogOut className="h-3.5 w-3.5" />
        Logout
      </button>
    </aside>
  );
}
