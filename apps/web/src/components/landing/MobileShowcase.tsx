'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  MapPin,
  Clock,
  ShieldCheck,
  CheckCircle2,
  Search,
  Home,
  Utensils,
  Package,
  User,
} from 'lucide-react';
import { DishIcon } from '@/components/ui/DishIcon';

export function MobileShowcase() {
  const reducedMotion = useReducedMotion();

  return (
    <div className="relative mx-auto w-full max-w-xl overflow-hidden rounded-3xl border border-amber-500/25 bg-gradient-to-br from-[#f6d69d] via-[#f2c882] to-[#e9b664] p-4 text-zinc-900 shadow-2xl sm:p-6">
      {/* Subtle concentric background arcs matching the template */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full border-[28px] border-white/15"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full border-[20px] border-white/15"
      />

      <div className="relative z-10 grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
        {/* Primary Phone Card: Choose a Dish */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 14, rotate: -2 }}
          animate={reducedMotion ? undefined : { opacity: 1, y: 0, rotate: -2 }}
          transition={{ duration: 0.35 }}
          className="sm:col-span-7 rounded-[24px] bg-white p-3.5 shadow-xl ring-1 ring-black/5"
        >
          <div className="mb-2.5 flex items-center justify-between text-[11px] font-semibold text-zinc-800">
            <span>Order with Genie</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
              <ShieldCheck className="h-3 w-3" />
              Veg · No Peanut
            </span>
          </div>

          {/* Mini Delivery Route Visual */}
          <div className="relative mb-3 h-24 overflow-hidden rounded-2xl bg-zinc-100 p-2.5">
            <div
              aria-hidden="true"
              className="absolute inset-0 opacity-35"
              style={{
                backgroundImage:
                  'linear-gradient(to right, #d4d4d8 1px, transparent 1px), linear-gradient(to bottom, #d4d4d8 1px, transparent 1px)',
                backgroundSize: '18px 18px',
              }}
            />
            <svg
              aria-hidden="true"
              viewBox="0 0 220 70"
              className="relative h-full w-full"
            >
              <path
                d="M 28 18 L 95 18 L 95 45 L 185 45"
                fill="none"
                stroke="#e59a28"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="28" cy="18" r="6" fill="#f59e0b" />
              <circle cx="185" cy="45" r="7" fill="#16a34a" />
            </svg>
            <div className="absolute bottom-2 left-2.5 rounded-lg bg-white/95 px-2 py-0.5 text-[10px] font-medium text-zinc-700 shadow-sm">
              Bengaluru · 18 mins ETA
            </div>
          </div>

          {/* Search Prompt Pill */}
          <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[11px] text-zinc-600">
            <Search className="h-3.5 w-3.5 text-zinc-400" />
            <span className="truncate">&ldquo;spicy veg under ₹300, no peanuts&rdquo;</span>
          </div>

          <div className="mb-1.5 text-[11px] font-bold text-zinc-800">
            Choose a Dish
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between rounded-xl border border-zinc-100 bg-white px-2.5 py-2">
              <div className="flex items-center gap-2">
                <DishIcon name="Masala Dosa" size={24} />
                <div>
                  <div className="text-[11px] font-semibold text-zinc-900">Masala Dosa</div>
                  <div className="text-[9px] text-zinc-500">18m · Chaat Hub 1</div>
                </div>
              </div>
              <span className="font-mono text-xs font-bold text-zinc-900">₹140</span>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-[#f7d89c] px-2.5 py-2 shadow-sm">
              <div className="flex items-center gap-2">
                <DishIcon name="Paneer Tikka" size={24} />
                <div>
                  <div className="text-[11px] font-semibold text-zinc-900">Paneer Tikka</div>
                  <div className="text-[9px] text-zinc-700">22m · Spice Garden</div>
                </div>
              </div>
              <span className="font-mono text-xs font-bold text-zinc-900">₹240</span>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-zinc-100 bg-white px-2.5 py-2">
              <div className="flex items-center gap-2">
                <DishIcon name="Veg Biryani" size={24} />
                <div>
                  <div className="text-[11px] font-semibold text-zinc-900">Veg Biryani</div>
                  <div className="text-[9px] text-zinc-500">25m · Biryani House</div>
                </div>
              </div>
              <span className="font-mono text-xs font-bold text-zinc-900">₹286</span>
            </div>
          </div>
        </motion.div>

        {/* Secondary Stacked Phone Cards (Home Guardrails + Live Order Confirmed) */}
        <div className="space-y-3 sm:col-span-5">
          {/* Top Mini Phone: Home / Guardrails */}
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 12, rotate: 2 }}
            animate={reducedMotion ? undefined : { opacity: 1, y: 0, rotate: 2 }}
            transition={{ duration: 0.35, delay: 0.08 }}
            className="rounded-[22px] bg-white p-3 shadow-xl ring-1 ring-black/5"
          >
            <div className="mb-2 rounded-xl bg-[#f6d69d] p-2.5">
              <div className="text-[10px] font-bold text-zinc-800">Home · Bengaluru</div>
              <div className="mt-1 flex items-center gap-1.5 rounded-lg bg-white px-2 py-1 text-[10px] text-zinc-600">
                <MapPin className="h-3 w-3 text-emerald-600" />
                <span className="truncate">Indiranagar, Bengaluru</span>
              </div>
            </div>

            <div className="space-y-1.5 text-[10px] text-zinc-700">
              <div className="flex items-center justify-between rounded-lg bg-zinc-50 px-2 py-1.5">
                <span className="font-medium">Allergens blocked</span>
                <span className="font-semibold text-emerald-700">Server-enforced</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-zinc-50 px-2 py-1.5">
                <span className="font-medium">Coupons &amp; budget</span>
                <span className="font-semibold text-amber-700">WELCOME50</span>
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-around border-t border-zinc-100 pt-2 text-zinc-400">
              <Home className="h-3.5 w-3.5 text-amber-500" />
              <Utensils className="h-3.5 w-3.5" />
              <Package className="h-3.5 w-3.5" />
              <User className="h-3.5 w-3.5" />
            </div>
          </motion.div>

          {/* Bottom Mini Phone: Order Confirmed / Live ETA */}
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 12, rotate: -1 }}
            animate={reducedMotion ? undefined : { opacity: 1, y: 0, rotate: -1 }}
            transition={{ duration: 0.35, delay: 0.14 }}
            className="rounded-[22px] bg-white p-3 shadow-xl ring-1 ring-black/5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span className="text-[11px] font-bold text-zinc-900">Order Confirmed</span>
              </div>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[9px] font-semibold text-emerald-700">
                PREPARING
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-1 text-[10px] text-zinc-500">
              <Clock className="h-3 w-3" />
              <span>Arriving in 18 mins · Live SSE</span>
            </div>
            <div className="mt-2 grid grid-cols-5 gap-1">
              <span className="h-1 rounded-full bg-emerald-500" />
              <span className="h-1 rounded-full bg-emerald-500" />
              <span className="h-1 rounded-full bg-emerald-500" />
              <span className="h-1 rounded-full bg-zinc-200" />
              <span className="h-1 rounded-full bg-zinc-200" />
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
