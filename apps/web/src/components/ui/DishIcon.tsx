'use client';

import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { getDishIcon, getCuisineIcon, DishIconId } from '@/lib/dish-icons';

const PHOTO_BY_ICON_ID: Partial<Record<DishIconId, string>> = {
  biryani: '/food/biryani.jpg',
  rice: '/food/biryani.jpg',
  flatbread: '/food/flatbread.jpg',
  vada: '/food/flatbread.jpg',
  dumpling: '/food/dumpling.jpg',
  curry: '/food/curry.jpg',
  chicken: '/food/curry.jpg',
  meat: '/food/curry.jpg',
  cheese: '/food/curry.jpg',
  skewers: '/food/curry.jpg',
  thali: '/food/curry.jpg',
  egg: '/food/curry.jpg',
  pan: '/food/curry.jpg',
  spicy: '/food/curry.jpg',
  noodles: '/food/noodles.jpg',
  pasta: '/food/noodles.jpg',
  chaat: '/food/chaat.jpg',
  burger: '/food/chaat.jpg',
  roll: '/food/chaat.jpg',
  sandwich: '/food/chaat.jpg',
  fries: '/food/chaat.jpg',
  taco: '/food/chaat.jpg',
  bread: '/food/chaat.jpg',
  salad: '/food/salad.jpg',
  soup: '/food/salad.jpg',
  fruit: '/food/salad.jpg',
  fish: '/food/fish.jpg',
  prawn: '/food/fish.jpg',
  crab: '/food/fish.jpg',
  gulab: '/food/gulab.jpg',
  custard: '/food/gulab.jpg',
  chocolate: '/food/gulab.jpg',
  cake: '/food/gulab.jpg',
  icecream: '/food/gulab.jpg',
  candy: '/food/gulab.jpg',
  coffee: '/food/gulab.jpg',
  tea: '/food/gulab.jpg',
  lassi: '/food/gulab.jpg',
  juice: '/food/gulab.jpg',
  plate: '/food/curry.jpg',
};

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
  const [imgFailed, setImgFailed] = useState(false);
  const meta = name
    ? getDishIcon({ name, cuisine })
    : getCuisineIcon(cuisine);

  const photoSrc = !imgFailed ? PHOTO_BY_ICON_ID[meta.id] : undefined;
  const radiusClass = size >= 40 ? 'rounded-xl' : 'rounded-lg';

  return (
    <motion.div
      aria-hidden="true"
      initial={prefersReducedMotion ? false : { scale: 0.9, opacity: 0 }}
      animate={prefersReducedMotion ? undefined : { scale: 1, opacity: 1 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden border ${radiusClass} ${meta.tintClass} ${
        blocked ? 'grayscale opacity-45' : ''
      } ${className}`}
    >
      {photoSrc ? (
        <img
          src={photoSrc}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <svg
          className="h-[68%] w-[68%]"
          aria-hidden="true"
          focusable="false"
        >
          <use href={`/dish-icons.svg#${meta.symbolId}`} />
        </svg>
      )}
    </motion.div>
  );
}
