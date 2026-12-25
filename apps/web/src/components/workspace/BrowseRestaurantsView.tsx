'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Star,
  Clock,
  Flame,
  ShieldAlert,
  ArrowLeft,
  Plus,
  Minus,
  SlidersHorizontal,
} from 'lucide-react';
import { DishIcon } from '@/components/ui/DishIcon';
import { CartData } from '@/components/CartPanel';
import { HiddenSummaryChip, HiddenSummaryData } from './RichChatCards';

interface RestaurantCard {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  is_open: boolean;
  estimated_eta_minutes: number;
  safe_dishes_count: number;
  price_band: number;
}

interface MenuDish {
  id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
  estimated_eta_minutes?: number;
  blocked_reason?: string | null;
}

interface BrowseRestaurantsViewProps {
  apiUrl: string;
  token: string;
  city: string;
  cart: CartData | null;
  onAddDish: (dishId: string, dishName: string, quantity?: number) => Promise<void>;
  onUpdateQty: (dishId: string, quantity: number) => Promise<void>;
  onClearAndAdd: (dishId: string, dishName: string, quantity?: number) => Promise<void>;
}

const CUISINES = [
  'All',
  'South Indian',
  'North Indian',
  'Chinese',
  'Biryani',
  'Street Food',
  'Healthy',
  'Seafood',
  'Desserts',
];

export function BrowseRestaurantsView({
  apiUrl,
  token,
  city,
  cart,
  onAddDish,
  onUpdateQty,
  onClearAndAdd,
}: BrowseRestaurantsViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const [restaurants, setRestaurants] = useState<RestaurantCard[]>([]);
  const [hiddenSummary, setHiddenSummary] = useState<HiddenSummaryData | null>(null);
  const [loading, setLoading] = useState(true);

  const [cuisine, setCuisine] = useState('All');
  const [vegOnly, setVegOnly] = useState(false);
  const [minRating, setMinRating] = useState('');
  const [maxEta, setMaxEta] = useState('');
  const [maxPrice, setMaxPrice] = useState('');

  const [selectedRest, setSelectedRest] = useState<RestaurantCard | null>(null);
  const [menuDishes, setMenuDishes] = useState<MenuDish[]>([]);
  const [menuHidden, setMenuHidden] = useState<HiddenSummaryData | null>(null);
  const [menuLoading, setMenuLoading] = useState(false);

  const [conflictPrompt, setConflictPrompt] = useState<{
    currentName: string;
    newName: string;
    dishId: string;
    dishName: string;
    quantity: number;
  } | null>(null);

  const fetchRestaurants = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (cuisine !== 'All') params.set('cuisine', cuisine);
      if (vegOnly) params.set('veg', 'true');
      if (minRating) params.set('minRating', minRating);
      if (maxEta) params.set('maxEtaMinutes', maxEta);
      if (maxPrice) params.set('maxPrice', maxPrice);

      const res = await fetch(`${apiUrl}/api/restaurants?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setRestaurants(data.restaurants ?? []);
        setHiddenSummary(data.hidden_summary ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, [apiUrl, token, cuisine, vegOnly, minRating, maxEta, maxPrice]);

  useEffect(() => {
    fetchRestaurants();
  }, [fetchRestaurants]);

  const openMenu = async (r: RestaurantCard) => {
    if (!r.is_open) return;
    setSelectedRest(r);
    setMenuLoading(true);
    try {
      const res = await fetch(`${apiUrl}/api/restaurants/${r.id}/menu`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setMenuDishes(data.dishes ?? []);
        setMenuHidden(data.hidden_summary ?? null);
      }
    } finally {
      setMenuLoading(false);
    }
  };

  const handleAddWithConflictCheck = async (
    dishId: string,
    dishName: string,
    qty: number = 1,
  ) => {
    if (
      selectedRest &&
      cart?.restaurant_id &&
      cart.restaurant_id !== selectedRest.id &&
      cart.items.length > 0
    ) {
      setConflictPrompt({
        currentName: cart.restaurant?.name ?? cart.restaurant_id,
        newName: selectedRest.name,
        dishId,
        dishName,
        quantity: qty,
      });
      return;
    }
    await onAddDish(dishId, dishName, qty);
  };

  if (selectedRest) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedRest(null)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] hover:border-[var(--border-strong)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All restaurants
          </button>
          <span className="text-xs text-[var(--fg-muted)]">
            {selectedRest.cuisine} · {selectedRest.estimated_eta_minutes} mins
          </span>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <DishIcon cuisine={selectedRest.cuisine} size={40} />
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-[var(--fg)]">{selectedRest.name}</h2>
            <p className="text-xs text-[var(--fg-muted)]">
              {selectedRest.city} · ★ {selectedRest.rating} · {selectedRest.safe_dishes_count} safe dishes
            </p>
          </div>
        </div>

        <HiddenSummaryChip summary={menuHidden} />

        {conflictPrompt && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs">
            <p className="font-medium text-[var(--fg)]">
              Your cart has items from <strong>{conflictPrompt.currentName}</strong>. Clear it and start a new cart with{' '}
              <strong>{conflictPrompt.newName}</strong>?
            </p>
            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  const p = conflictPrompt;
                  setConflictPrompt(null);
                  await onClearAndAdd(p.dishId, p.dishName, p.quantity);
                }}
                className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-[11px] font-semibold text-[var(--accent-fg)]"
              >
                Clear and add
              </button>
              <button
                type="button"
                onClick={() => setConflictPrompt(null)}
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-[11px] text-[var(--fg)]"
              >
                Keep current
              </button>
            </div>
          </div>
        )}

        {menuLoading ? (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface)]"
              />
            ))}
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {menuDishes.map((d) => {
              const blocked = Boolean(d.blocked_reason);
              const inCart = cart?.items.find((i) => i.dish_id === d.id);
              const qty = inCart?.quantity ?? 0;

              return (
                <div
                  key={d.id}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 text-xs ${
                    blocked
                      ? 'border-[var(--border)] bg-[var(--bg)] opacity-65'
                      : 'border-[var(--border)] bg-[var(--surface)]'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <DishIcon name={d.name} cuisine={selectedRest.cuisine} size={40} blocked={blocked} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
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
                        <span className="shrink-0 font-mono font-bold text-[var(--fg)]">₹{d.price}</span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-[var(--fg-muted)]">
                        <span>{d.prep_minutes}m prep</span>
                        {d.spice_level > 0 && (
                          <span className="inline-flex items-center" title={`Spice ${d.spice_level}/5`}>
                            {Array.from({ length: Math.min(5, d.spice_level) }).map((_, i) => (
                              <Flame key={i} className="h-2.5 w-2.5 text-orange-400" />
                            ))}
                          </span>
                        )}
                        {d.allergens.length > 0 && (
                          <span>Allergens: {d.allergens.join(', ')}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3">
                    {blocked ? (
                      <div className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2 py-1 text-[10px] text-red-300">
                        <ShieldAlert className="h-3 w-3 shrink-0" />
                        <span>{d.blocked_reason}</span>
                      </div>
                    ) : qty > 0 ? (
                      <div className="flex items-center justify-between">
                        <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5">
                          <button
                            type="button"
                            aria-label={`Decrease ${d.name} quantity`}
                            onClick={() => onUpdateQty(d.id, qty - 1)}
                            className="rounded p-1 text-[var(--fg-muted)] hover:bg-[var(--surface)] hover:text-[var(--fg)]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-[1.5rem] text-center font-mono text-xs font-semibold text-[var(--fg)]">
                            {qty}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase ${d.name} quantity`}
                            disabled={qty >= 20}
                            onClick={() => onUpdateQty(d.id, Math.min(20, qty + 1))}
                            className="rounded p-1 text-[var(--fg-muted)] hover:bg-[var(--surface)] hover:text-[var(--fg)] disabled:opacity-30"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                        <span className="font-mono text-[11px] text-[var(--fg-muted)]">
                          ₹{d.price * qty}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAddWithConflictCheck(d.id, d.name, 1)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-fg)] transition hover:opacity-90"
                        >
                          <Plus className="h-3 w-3" />
                          Add
                        </button>
                        {[2, 3].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => handleAddWithConflictCheck(d.id, d.name, n)}
                            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[10px] font-mono text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                          >
                            ×{n}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[var(--fg)]">
            Browse restaurants in {city}
          </h2>
          <p className="text-xs text-[var(--fg-muted)]">
            Same server safety checks as chat. Closed restaurants cannot be opened.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs text-[var(--fg-muted)]">
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>{restaurants.length} places</span>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
        <select
          aria-label="Filter by cuisine"
          value={cuisine}
          onChange={(e) => setCuisine(e.target.value)}
          className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--fg)]"
        >
          {CUISINES.map((c) => (
            <option key={c} value={c}>
              {c === 'All' ? 'All cuisines' : c}
            </option>
          ))}
        </select>

        <button
          type="button"
          aria-pressed={vegOnly}
          onClick={() => setVegOnly((v) => !v)}
          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
            vegOnly
              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
              : 'border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)]'
          }`}
        >
          Veg only
        </button>

        <select
          aria-label="Filter by minimum rating"
          value={minRating}
          onChange={(e) => setMinRating(e.target.value)}
          className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--fg)]"
        >
          <option value="">Any rating</option>
          <option value="4">4.0+ ★</option>
          <option value="4.5">4.5+ ★</option>
        </select>

        <select
          aria-label="Filter by max ETA"
          value={maxEta}
          onChange={(e) => setMaxEta(e.target.value)}
          className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--fg)]"
        >
          <option value="">Any ETA</option>
          <option value="25">Under 25m</option>
          <option value="35">Under 35m</option>
        </select>

        <select
          aria-label="Filter by max dish price"
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--fg)]"
        >
          <option value="">Any price</option>
          <option value="200">Under ₹200</option>
          <option value="350">Under ₹350</option>
          <option value="500">Under ₹500</option>
        </select>
      </div>

      <HiddenSummaryChip summary={hiddenSummary} />

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
            />
          ))}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {restaurants.map((r) => (
            <motion.button
              key={r.id}
              type="button"
              disabled={!r.is_open}
              whileHover={r.is_open && !prefersReducedMotion ? { y: -1 } : undefined}
              onClick={() => openMenu(r)}
              className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                r.is_open
                  ? 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]'
                  : 'cursor-not-allowed border-[var(--border)] bg-[var(--bg)] opacity-50 grayscale'
              }`}
            >
              <DishIcon cuisine={r.cuisine} size={40} blocked={!r.is_open} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-[var(--fg)]">{r.name}</span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      r.is_open
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-zinc-500/20 text-zinc-400'
                    }`}
                  >
                    {r.is_open ? 'Open' : 'Closed'}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--fg-muted)]">
                  <span>{r.cuisine}</span>
                  <span className="inline-flex items-center gap-0.5">
                    <Star className="h-3 w-3" />
                    {r.rating}
                  </span>
                  <span className="inline-flex items-center gap-0.5">
                    <Clock className="h-3 w-3" />
                    {r.estimated_eta_minutes}m
                  </span>
                  <span>{r.safe_dishes_count} safe</span>
                </div>
              </div>
            </motion.button>
          ))}
        </div>
      )}
    </div>
  );
}
