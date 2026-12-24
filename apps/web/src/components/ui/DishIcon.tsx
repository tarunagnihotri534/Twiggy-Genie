'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { getDishIcon, getCuisineIcon } from '@/lib/dish-icons';

interface DishIconProps {
  name?: string | null;
  cuisine?: string | null;
  size?: 24 | 32 | 40;
  blocked?: boolean;
  className?: string;
}

export function DishIcon({
  name,
  cuisine,
  size = 32,
  blocked = false,
  className = '',
}: DishIconProps) {
  const prefersReducedMotion = useReducedMotion();
  const meta = name
    ? getDishIcon({ name, cuisine })
    : getCuisineIcon(cuisine);

  const radiusClass = size >= 40 ? 'rounded-xl' : 'rounded-lg';

  return (
    <motion.div
      aria-hidden="true"
      initial={prefersReducedMotion ? false : { scale: 0.9, opacity: 0 }}
      animate={prefersReducedMotion ? undefined : { scale: 1, opacity: 1 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      style={{ width: size, height: size }}
      className={`inline-flex shrink-0 items-center justify-center border ${radiusClass} ${meta.tintClass} ${
        blocked ? 'grayscale opacity-45' : ''
      } ${className}`}
    >
      <svg
        className="h-[68%] w-[68%]"
        aria-hidden="true"
        focusable="false"
      >
        <use href={`/dish-icons.svg#${meta.symbolId}`} />
      </svg>
    </motion.div>
  );
}
