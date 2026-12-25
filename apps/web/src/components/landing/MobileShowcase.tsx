'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Clock,
  ShieldCheck,
  CheckCircle2,
  Search,
  ShoppingBag,
  EyeOff,
  Tag,
} from 'lucide-react';
import { DishIcon } from '@/components/ui/DishIcon';

function SlimPhoneFrame({
  children,
  rotate = 0,
  floatDelay = 0,
  className = '',
}: {
  children: React.ReactNode;
  rotate?: number;
  floatDelay?: number;
  className?: string;
}) {
  const reducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 12, rotate }}
      animate={
        reducedMotion
          ? { opacity: 1, rotate }
          : {
              opacity: 1,
              rotate,
              y: [0, -5, 0],
            }
      }
      transition={
        reducedMotion
          ? { duration: 0.2 }
          : {
              opacity: { duration: 0.35 },
              y: {
                duration: 5.5,
                repeat: Infinity,
                ease: 'easeInOut',
                delay: floatDelay,
              },
            }
      }
      className={`rounded-[28px] border-[6px] border-white bg-[#fcfcfc] p-3 text-zinc-900 shadow-[0_18px_44px_rgba(90,52,6,0.18)] ring-1 ring-black/5 ${className}`}
    >
      {/* Small notch pill */}
      <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-zinc-200" />
      {children}
    </motion.div>
  );
}

export function MobileShowcase() {
  return (
    <div className="relative mx-auto w-full max-w-2xl py-2">
      <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
        {/* Phone 1: Dish List with DishIcons + Hidden Summary */}
        <div className="sm:col-span-7">
          <SlimPhoneFrame rotate={-3} floatDelay={0}>
            <div className="mb-2 flex items-center justify-between text-[10px] font-semibold text-zinc-800">
              <span>Spice Garden · Bengaluru</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-semibold text-emerald-700">
                <ShieldCheck className="h-2.5 w-2.5" />
                Veg · No Peanut
              </span>
            </div>

            <div className="mb-2.5 flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[10px] text-zinc-700">
              <Search className="h-3 w-3 shrink-0 text-zinc-400" />
              <span className="truncate">&ldquo;spicy veg under ₹300, no peanuts&rdquo;</span>
            </div>

            <div className="space-y-1.5">
              {[
                { name: 'Masala Dosa', sub: '18m · Chaat Hub 1', price: '₹140', highlight: false },
                { name: 'Paneer Tikka', sub: '22m · Spice Garden', price: '₹240', highlight: true },
                { name: 'Veg Biryani', sub: '25m · Biryani House', price: '₹286', highlight: false },
              ].map((dish) => (
                <div
                  key={dish.name}
                  className={`flex items-center justify-between rounded-xl px-2.5 py-2 ${
                    dish.highlight
                      ? 'bg-[#fae1b2] shadow-sm'
                      : 'border border-zinc-100 bg-white'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <DishIcon name={dish.name} size={24} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                        <span className="truncate text-[11px] font-semibold text-zinc-900">
                          {dish.name}
                        </span>
                      </div>
                      <div className="text-[9px] text-zinc-600">{dish.sub}</div>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-bold text-zinc-900">
                    {dish.price}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[9px] text-zinc-600">
              <EyeOff className="h-3 w-3 shrink-0 text-zinc-500" />
              <span className="truncate">Hid 14 dishes: 9 contain peanut, 5 non-veg</span>
            </div>
          </SlimPhoneFrame>
        </div>

        {/* Right Column: Phone 2 (Cart + Budget Bar) & Phone 3 (Order Tracker) */}
        <div className="space-y-4 sm:col-span-5">
          {/* Phone 2: Live Cart with Budget Bar */}
          <SlimPhoneFrame rotate={3} floatDelay={0.6}>
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-zinc-900">
                <ShoppingBag className="h-3 w-3 text-amber-600" />
                Live Cart
              </span>
              <span className="font-mono text-[9px] text-zinc-600">18m ETA</span>
            </div>

            {/* Budget Bar */}
            <div className="mb-2 rounded-lg border border-zinc-200 bg-zinc-50 p-2">
              <div className="mb-1 flex items-center justify-between text-[9px] text-zinc-700">
                <span>Session budget</span>
                <span className="font-mono font-semibold text-zinc-900">₹240 of ₹300</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
                <div className="h-full w-4/5 rounded-full bg-emerald-600" />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg bg-emerald-500/10 px-2 py-1 text-[9px] font-medium text-emerald-800">
              <span className="inline-flex items-center gap-1">
                <Tag className="h-2.5 w-2.5" />
                WELCOME50
              </span>
              <span className="font-mono">-₹50</span>
            </div>

            <div className="mt-2 flex items-center justify-between border-t border-zinc-100 pt-1.5 text-[10px] font-bold text-zinc-900">
              <span>Payable Total</span>
              <span className="font-mono">₹190</span>
            </div>
          </SlimPhoneFrame>

          {/* Phone 3: Order Tracker */}
          <SlimPhoneFrame rotate={-2} floatDelay={1.2}>
            <div className="flex items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-zinc-900">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Order Confirmed
              </span>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[8px] font-semibold text-emerald-800">
                PREPARING
              </span>
            </div>

            <div className="mt-1.5 flex items-center gap-1 text-[9px] text-zinc-600">
              <Clock className="h-2.5 w-2.5" />
              <span>PLACED → ACCEPTED → PREPARING</span>
            </div>

            <div className="mt-2 grid grid-cols-5 gap-1">
              <span className="h-1 rounded-full bg-emerald-600" />
              <span className="h-1 rounded-full bg-emerald-600" />
              <span className="h-1 rounded-full bg-emerald-600" />
              <span className="h-1 rounded-full bg-zinc-200" />
              <span className="h-1 rounded-full bg-zinc-200" />
            </div>
          </SlimPhoneFrame>
        </div>
      </div>
    </div>
  );
}
