'use client';

import React from 'react';
import Image from 'next/image';
import { useTheme } from '@/components/ui/ThemeToggle';

interface BrandLogoProps {
  className?: string;
  priority?: boolean;
}

export function BrandLogo({ className = 'h-10 w-auto', priority = false }: BrandLogoProps) {
  const { theme } = useTheme();
  const src = theme === 'light' ? '/logo.png' : '/logo-dark.png';

  return (
    <span className="inline-flex items-center select-none">
      <Image
        src={src}
        alt="Twiggy Genie"
        width={240}
        height={130}
        priority={priority}
        className={`object-contain ${className}`}
      />
    </span>
  );
}
