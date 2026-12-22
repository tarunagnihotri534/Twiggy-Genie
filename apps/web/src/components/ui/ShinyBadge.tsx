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
      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
      : 'bg-[var(--surface-2)] text-[var(--fg-muted)] border-[var(--border)]';

  return (
    <motion.span
      whileHover={{ scale: 1.02 }}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide uppercase ${styles} ${className}`}
    >
      {children}
    </motion.span>
  );
}
