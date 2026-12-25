'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  Minus,
  Plus,
  Tag,
  Check,
  Clock,
  Star,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { DishIcon } from '@/components/ui/DishIcon';
import { PhoneFrame } from './PhoneFrame';

const ORDER_DISHES = [
  { name: 'Masala Dosa', sub: 'Chaat Hub · 18m', price: '₹140' },
  { name: 'Paneer Tikka', sub: 'Spice Garden · 22m', price: '₹240' },
  { name: 'Veg Biryani', sub: 'Biryani House · 25m', price: '₹286' },
];

const TRACKER_STEPS = [
  { label: 'PLACED', state: 'done' },
  { label: 'ACCEPTED', state: 'done' },
  { label: 'PREPARING', state: 'active' },
  { label: 'OUT FOR DELIVERY', state: 'pending' },
  { label: 'DELIVERED', state: 'pending' },
] as const;

const RESTAURANTS = [
  { name: 'Spice Garden', cuisine: 'North Indian', rating: '4.7', eta: '22m' },
  { name: 'Chaat Hub 1', cuisine: 'South Indian', rating: '4.6', eta: '18m' },
  { name: 'Dosa Corner', cuisine: 'South Indian', rating: '4.5', eta: '20m' },
];

function OrderScreen() {
  return (
    <div className="flex h-full flex-col justify-between gap-2.5 py-1">
      <div className="flex items-center justify-between gap-1">
        <Image
          src="/logo.png"
          alt="Twiggy Genie"
          width={84}
          height={45}
          style={{ width: 'auto', height: '22px' }}
        />
        <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
          Veg · Safe
        </span>
      </div>

      <div className="flex justify-end">
        <div className="rounded-2xl rounded-br-sm bg-zinc-950 px-3 py-2 text-[11px] font-medium text-white">
          spicy veg under ₹300
        </div>
      </div>

      <div className="space-y-2.5">
        {ORDER_DISHES.map((dish) => (
          <div
            key={dish.name}
            className="flex items-center justify-between gap-1.5 rounded-xl border border-zinc-200/80 bg-white px-2.5 py-2"
          >
            <div className="flex min-w-0 items-center gap-2">
              <DishIcon name={dish.name} size={24} />
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-600" />
                  <span className="truncate text-[11px] font-semibold text-zinc-900">
                    {dish.name}
                  </span>
                </div>
                <div className="truncate text-[11px] text-zinc-500">{dish.sub}</div>
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-0.5">
              <span className="font-mono text-[11px] font-bold text-zinc-900">
                {dish.price}
              </span>
              <span className="rounded bg-zinc-950 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                Add
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CartScreen() {
  return (
    <div className="flex h-full flex-col justify-between gap-2 py-1">
      <div className="border-b border-zinc-200 pb-1.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          Cart
        </div>
        <div className="text-[13px] font-bold text-zinc-900">Spice Garden</div>
      </div>

      <div className="space-y-2">
        {[
          { name: 'Paneer Tikka', price: '₹160', qty: 1 },
          { name: 'Masala Dosa', price: '₹80', qty: 1 },
        ].map((item) => (
          <div
            key={item.name}
            className="flex items-center justify-between gap-1.5 rounded-xl border border-zinc-200/80 bg-white px-2.5 py-2"
          >
            <div className="min-w-0">
              <div className="truncate text-[11px] font-semibold text-zinc-900">
                {item.name}
              </div>
              <div className="font-mono text-[11px] text-zinc-600">{item.price}</div>
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px]">
              <Minus className="h-3 w-3 text-zinc-500" />
              <span className="font-mono font-semibold">{item.qty}</span>
              <Plus className="h-3 w-3 text-zinc-500" />
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-1.5 rounded-xl border border-zinc-200/80 bg-white p-2.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-zinc-600">Budget</span>
          <span className="font-mono font-semibold text-zinc-900">₹240 / ₹300</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
          <div className="h-full w-4/5 rounded-full bg-emerald-600" />
        </div>
        <div className="flex items-center justify-between text-[11px] font-medium text-emerald-700">
          <span className="inline-flex items-center gap-1">
            <Tag className="h-3 w-3" />
            WELCOME50
          </span>
          <span className="font-mono">-₹50</span>
        </div>
        <div className="flex items-center justify-between border-t border-zinc-100 pt-1 text-[12px] font-bold text-zinc-900">
          <span>Payable</span>
          <span className="font-mono">₹190</span>
        </div>
      </div>

      <div className="rounded-xl bg-zinc-950 py-2 text-center text-[12px] font-semibold text-white">
        Confirm order
      </div>
    </div>
  );
}

function TrackingScreen() {
  return (
    <div className="flex h-full flex-col justify-between gap-2 py-1">
      <div className="flex items-center gap-2 border-b border-zinc-200 pb-2">
        <DishIcon name="Paneer Tikka" size={32} />
        <div className="min-w-0">
          <div className="truncate text-[13px] font-bold text-zinc-900">
            Spice Garden
          </div>
          <div className="inline-flex items-center gap-1 text-[11px] text-zinc-600">
            <Clock className="h-3 w-3" />
            <span>ETA 18 mins</span>
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-3 py-1">
        {TRACKER_STEPS.map((step, idx) => {
          const isDone = step.state === 'done';
          const isActive = step.state === 'active';
          return (
            <div key={step.label} className="relative flex items-center gap-2">
              {idx < TRACKER_STEPS.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`absolute left-[9px] top-5 h-4 w-[2px] ${
                    isDone ? 'bg-emerald-600' : 'bg-zinc-200'
                  }`}
                />
              )}
              <span
                className={`relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${
                  isDone
                    ? 'bg-emerald-600 text-white'
                    : isActive
                      ? 'border-2 border-emerald-600 bg-emerald-50 text-emerald-700'
                      : 'border border-zinc-300 bg-white'
                }`}
              >
                {isDone && <Check className="h-3 w-3" />}
                {isActive && <span className="h-2 w-2 rounded-full bg-emerald-600" />}
              </span>
              <span
                className={`text-[11px] font-semibold ${
                  isDone || isActive ? 'text-zinc-900' : 'text-zinc-400'
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl bg-emerald-500/15 px-2.5 py-1.5 text-center text-[11px] font-semibold text-emerald-800">
        Live Tracking
      </div>
    </div>
  );
}

function RestaurantsScreen() {
  return (
    <div className="flex h-full flex-col justify-between gap-2 py-1">
      <div className="border-b border-zinc-200 pb-1.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          Bengaluru
        </div>
        <div className="text-[13px] font-bold text-zinc-900">
          Restaurants
        </div>
      </div>

      <div className="flex-1 space-y-2.5">
        {RESTAURANTS.map((r) => (
          <div
            key={r.name}
            className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-white px-2.5 py-2"
          >
            <div className="flex min-w-0 items-center gap-2">
              <DishIcon cuisine={r.cuisine} size={24} />
              <div className="min-w-0">
                <div className="truncate text-[11px] font-semibold text-zinc-900">
                  {r.name}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                  <span className="inline-flex items-center gap-0.5">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                    {r.rating}
                  </span>
                  <span>· {r.eta}</span>
                </div>
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
              Open
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ProfileScreen() {
  return (
    <div className="flex h-full flex-col justify-start gap-4 py-1">
      <div className="border-b border-zinc-200 pb-1.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          Guardrails
        </div>
        <div className="text-[13px] font-bold text-zinc-900">
          Food Profile
        </div>
      </div>

      <div className="space-y-2.5">
        <div className="rounded-xl border border-zinc-200/80 bg-white p-2.5">
          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-700">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Diet Preference
          </div>
          <div className="mt-1 text-[12px] font-bold text-zinc-900">
            Pure Veg · Bengaluru
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200/80 bg-white p-2.5">
          <div className="text-[11px] font-semibold text-zinc-700">
            Blocked Allergens
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <span className="rounded-full bg-zinc-950 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              Peanut
            </span>
            <span className="rounded-full bg-zinc-950 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              Dairy
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200/80 bg-white p-2.5">
          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-700">
            <Wallet className="h-3.5 w-3.5 text-zinc-700" />
            Default Budget
          </div>
          <div className="mt-1 font-mono text-[13px] font-bold text-zinc-900">
            ₹300 max
          </div>
        </div>
      </div>
    </div>
  );
}

export function MobileShowcase() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [desktopScale, setDesktopScale] = useState(0.74);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      // Fit rotated 508px-wide 2-col grid cleanly inside right 55% while spanning full hero height
      const byWidth = Math.max(0.55, Math.min(0.86, w / 860));
      setDesktopScale(byWidth);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={containerRef} className="relative flex w-full items-center justify-center">
      {/* Desktop / Tablet: Flat unrotated 508x1556 grid rotated 22deg as one unit */}
      <div className="hidden md:flex items-center justify-center">
        <div
          className="relative w-[508px] h-[1556px] shrink-0"
          style={{
            transform: `scale(${desktopScale}) rotate(22deg)`,
            transformOrigin: 'center center',
          }}
        >
          {/* Left column (x = 0): Cart (y = 150), Guardrails (y = 678) */}
          <div className="absolute left-0 top-[150px]">
            <PhoneFrame floatDelay={0.3}>
              <CartScreen />
            </PhoneFrame>
          </div>
          <div className="absolute left-0 top-[678px]">
            <PhoneFrame floatDelay={0.9}>
              <ProfileScreen />
            </PhoneFrame>
          </div>

          {/* Right column (x = 268): Order (y = 0), Tracking (y = 528), Restaurants (y = 1056) */}
          <div className="absolute left-[268px] top-0">
            <PhoneFrame floatDelay={0}>
              <OrderScreen />
            </PhoneFrame>
          </div>
          <div className="absolute left-[268px] top-[528px]">
            <PhoneFrame floatDelay={0.6}>
              <TrackingScreen />
            </PhoneFrame>
          </div>
          <div className="absolute left-[268px] top-[1056px]">
            <PhoneFrame floatDelay={1.2}>
              <RestaurantsScreen />
            </PhoneFrame>
          </div>
        </div>
      </div>

      {/* Mobile (<768px): Same 2-column parallel 22deg grid with 2x2 phones, ~70% width */}
      <div className="flex md:hidden w-full items-center justify-center">
        <div
          className="relative w-[508px] h-[1178px] shrink-0"
          style={{
            transform: 'scale(0.25) rotate(22deg)',
            transformOrigin: 'center center',
            marginTop: '-435px',
            marginBottom: '-435px',
          }}
        >
          <div className="absolute left-0 top-[120px]">
            <PhoneFrame floatDelay={0.3}>
              <CartScreen />
            </PhoneFrame>
          </div>
          <div className="absolute left-0 top-[648px]">
            <PhoneFrame floatDelay={0.9}>
              <ProfileScreen />
            </PhoneFrame>
          </div>
          <div className="absolute left-[268px] top-0">
            <PhoneFrame floatDelay={0}>
              <OrderScreen />
            </PhoneFrame>
          </div>
          <div className="absolute left-[268px] top-[528px]">
            <PhoneFrame floatDelay={0.6}>
              <TrackingScreen />
            </PhoneFrame>
          </div>
        </div>
      </div>
    </div>
  );
}
