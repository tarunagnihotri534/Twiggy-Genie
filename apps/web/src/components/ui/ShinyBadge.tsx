'use client';

import React from 'react';
import { motion } from 'framer-motion';

export function ShinyBadge({
  children,
  variant = 'default',
  className = '',
}: {
  children: React.ReactNode;
  variant?: 'default' | 'inverted';
  className?: string;
}) {
  const styles =
    variant === 'inverted'
      ? 'bg-white text-black border-white'
      : 'bg-[#121212] text-zinc-200 border-[#2b2b2b]';

  return (
    <motion.span
      whileHover={{ scale: 1.03 }}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide uppercase ${styles} ${className}`}
    >
      {children}
    </motion.span>
  );
}
