'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Terminal, CheckCircle2, ShoppingBag, ShieldCheck, Clock } from 'lucide-react';

const DEMO_TOOLS = [
  { name: 'search_restaurants', detail: 'city: Bengaluru, veg: true' },
  { name: 'get_menu', detail: 'R001 · maxPrice: 300' },
  { name: 'add_to_cart', detail: 'D0008 · peanut-free verified' },
];

export function AnimatedChatDemo() {
  const reducedMotion = useReducedMotion();
  const [step, setStep] = useState<number>(reducedMotion ? 3 : 0);

  useEffect(() => {
    if (reducedMotion) {
      setStep(3);
      return;
    }

    const durations = [1600, 1800, 2200, 3200];
    const timer = setTimeout(() => {
      setStep((s) => (s + 1) % 4);
    }, durations[step]);

    return () => clearTimeout(timer);
  }, [step, reducedMotion]);

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-lg sm:p-5">
      <div className="mb-3 flex items-center justify-between border-b border-[var(--border)] pb-2.5">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[var(--fg)]" />
          <span className="font-mono text-[11px] font-medium text-[var(--fg-muted)]">
            LIVE MCP DEMO
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[10px] text-[var(--fg-muted)]">
          <ShieldCheck className="h-3 w-3 text-[var(--fg)]" />
          Diet: Veg · No Peanut
        </span>
      </div>

      <div className="min-h-[210px] space-y-3">
        {/* User message */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex justify-end"
        >
          <div className="rounded-2xl bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-[var(--accent-fg)]">
            spicy veg under ₹300, no peanuts
          </div>
        </motion.div>

        {/* Tool call chips */}
        <AnimatePresence>
          {step >= 1 && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex flex-wrap gap-1.5"
            >
              {DEMO_TOOLS.map((t, idx) => (
                <motion.div
                  key={t.name}
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: reducedMotion ? 0 : idx * 0.14 }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 font-mono text-[10px] text-[var(--fg)]"
                >
                  <Terminal className="h-3 w-3 text-[var(--fg-muted)]" />
                  <span>{t.name}</span>
                  <CheckCircle2 className="h-3 w-3 text-[var(--fg)]" />
                </motion.div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Cart preview card */}
        <AnimatePresence>
          {step >= 2 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] p-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--accent)] text-[var(--accent-fg)]">
                    <ShoppingBag className="h-3.5 w-3.5" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[var(--fg)]">
                      Masala Dosa (Regular) × 1
                    </div>
                    <div className="text-[10px] text-[var(--fg-muted)]">
                      Chaat Hub 1 · Veg · Peanut-free
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-xs font-bold text-[var(--fg)]">
                    ₹286
                  </div>
                  <div className="inline-flex items-center gap-0.5 text-[10px] text-[var(--fg-muted)]">
                    <Clock className="h-2.5 w-2.5" />
                    18m
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Confirmation prompt */}
        <AnimatePresence>
          {step >= 3 && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--fg-muted)]"
            >
              Ready to order from <span className="font-medium text-[var(--fg)]">Chaat Hub 1</span> for{' '}
              <span className="font-mono font-semibold text-[var(--fg)]">₹286</span>. Reply{' '}
              <span className="font-semibold text-[var(--fg)]">&ldquo;yes&rdquo;</span> to place your order.
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
