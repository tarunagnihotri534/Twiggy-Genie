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
  ArrowLeft,
  Star,
} from 'lucide-react';
import { DishIcon } from '@/components/ui/DishIcon';

function PhoneBezel({
  children,
  className = '',
  rotate = 0,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  rotate?: number;
  delay?: number;
}) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 18, rotate }}
      animate={reducedMotion ? undefined : { opacity: 1, y: 0, rotate }}
      transition={{ duration: 0.4, delay }}
      className={`rounded-[34px] border-[6px] border-white bg-[#fcfcfc] p-3 text-zinc-900 shadow-[0_24px_60px_rgba(120,72,10,0.25)] ring-1 ring-black/5 ${className}`}
    >
      {/* Subtle top speaker notch */}
      <div className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-zinc-200" />
      {children}
    </motion.div>
  );
}

export function MobileShowcase() {
  return (
    <div className="relative mx-auto flex w-full max-w-2xl items-center justify-center py-4 lg:py-0">
      <div className="grid w-full grid-cols-1 items-center gap-5 sm:grid-cols-12">
        {/* Main Tilted Phone Bezel: Choose a Dish */}
        <div className="sm:col-span-7">
          <PhoneBezel rotate={-6} delay={0}>
            <div className="mb-2.5 flex items-center justify-between text-[11px] font-bold text-zinc-800">
              <span className="inline-flex items-center gap-1">
                <ArrowLeft className="h-3 w-3 text-zinc-500" />
                Order Food
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-semibold text-emerald-700">
                <ShieldCheck className="h-2.5 w-2.5" />
                Veg · No Peanut
              </span>
            </div>

            {/* Mini Delivery Route Map */}
            <div className="relative mb-2.5 h-28 overflow-hidden rounded-2xl bg-zinc-100 p-2">
              <div
                aria-hidden="true"
                className="absolute inset-0 opacity-40"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, #d4d4d8 1px, transparent 1px), linear-gradient(to bottom, #d4d4d8 1px, transparent 1px)',
                  backgroundSize: '18px 18px',
                }}
              />
              <svg
                aria-hidden="true"
                viewBox="0 0 220 80"
                className="relative h-full w-full"
              >
                <path
                  d="M 28 20 L 105 20 L 105 55 L 188 55"
                  fill="none"
                  stroke="#e59a28"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="28" cy="20" r="6" fill="#f59e0b" />
                <circle cx="188" cy="55" r="7" fill="#16a34a" />
              </svg>
              <div className="absolute bottom-2 left-2 rounded-lg bg-white/95 px-2 py-0.5 text-[9px] font-semibold text-zinc-700 shadow-sm">
                Bengaluru · 18 mins ETA
              </div>
            </div>

            {/* Search Prompt */}
            <div className="mb-2.5 flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[10px] text-zinc-600">
              <Search className="h-3 w-3 text-zinc-400" />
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
          </PhoneBezel>
        </div>

        {/* Right Column: Two Stacked Tilted Phone Bezels */}
        <div className="space-y-4 sm:col-span-5">
          <PhoneBezel rotate={6} delay={0.08}>
            <div className="mb-2 rounded-2xl bg-[#f6d69d] p-2.5">
              <div className="text-[10px] font-bold text-zinc-900">Home · Bengaluru</div>
              <div className="mt-1 flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[9px] text-zinc-600">
                <MapPin className="h-2.5 w-2.5 text-emerald-600" />
                <span className="truncate">Indiranagar, Bengaluru</span>
              </div>
            </div>

            <div className="space-y-1.5 text-[10px] text-zinc-700">
              <div className="flex items-center justify-between rounded-lg bg-zinc-50 px-2 py-1.5">
                <span>Allergens</span>
                <span className="font-semibold text-emerald-700">Server-blocked</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-zinc-50 px-2 py-1.5">
                <span>Coupon</span>
                <span className="font-semibold text-amber-700">WELCOME50</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-zinc-50 px-2 py-1.5">
                <span>Rating</span>
                <span className="inline-flex items-center gap-0.5 font-semibold text-zinc-800">
                  <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                  4.8
                </span>
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-around border-t border-zinc-100 pt-2 text-zinc-400">
              <Home className="h-3.5 w-3.5 text-amber-500" />
              <Utensils className="h-3.5 w-3.5" />
              <Package className="h-3.5 w-3.5" />
              <User className="h-3.5 w-3.5" />
            </div>
          </PhoneBezel>

          <PhoneBezel rotate={-4} delay={0.14}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span className="text-[11px] font-bold text-zinc-900">Booking Confirmed</span>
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
          </PhoneBezel>
        </div>
      </div>
    </div>
  );
}
