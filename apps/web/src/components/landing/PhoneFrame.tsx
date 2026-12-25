'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface PhoneFrameProps {
  children: React.ReactNode;
  floatDelay?: number;
  className?: string;
}

export function PhoneFrame({
  children,
  floatDelay = 0,
  className = '',
}: PhoneFrameProps) {
  const reducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={
        reducedMotion
          ? { opacity: 1 }
          : {
              opacity: 1,
              y: [0, -4, 0],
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
      className={`relative w-[240px] h-[500px] shrink-0 rounded-[34px] border-[4px] border-[#f4f1ea] bg-[#fffcf7] shadow-[0_14px_34px_rgba(120,72,10,0.14)] ring-1 ring-black/10 overflow-hidden flex flex-col justify-between ${className}`}
    >
      {/* Top Status Bar + Light-Grey Pill Notch */}
      <div className="relative flex h-7 shrink-0 items-center justify-between px-4 pt-1 text-[11px] font-semibold text-zinc-700 select-none">
        <span>9:41</span>
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-1.5 h-[14px] w-[58px] -translate-x-1/2 rounded-full bg-zinc-200/90"
        />
        <div aria-hidden="true" className="flex items-center gap-1">
          <div className="flex items-end gap-[1.5px]">
            <span className="h-1 w-[2px] rounded-full bg-zinc-700" />
            <span className="h-1.5 w-[2px] rounded-full bg-zinc-700" />
            <span className="h-2 w-[2px] rounded-full bg-zinc-700" />
          </div>
          <div className="flex h-2 w-3.5 items-center rounded-[2px] border border-zinc-700 p-[1px]">
            <span className="h-full w-full rounded-[1px] bg-zinc-700" />
          </div>
        </div>
      </div>

      {/* Screen Content */}
      <div className="flex flex-1 flex-col overflow-hidden px-3 py-1.5 text-zinc-900">
        {children}
      </div>

      {/* Bottom Home Indicator Bar */}
      <div className="flex h-4 shrink-0 items-center justify-center">
        <div className="h-1 w-20 rounded-full bg-zinc-900/15" />
      </div>
    </motion.div>
  );
}
