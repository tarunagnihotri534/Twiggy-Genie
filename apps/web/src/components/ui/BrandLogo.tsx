'use client';

import React from 'react';
import Image from 'next/image';

interface BrandLogoProps {
  className?: string;
  priority?: boolean;
}

export function BrandLogo({ className = 'h-10 w-auto', priority = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center select-none">
      <Image
        src="/logo.png"
        alt="Twiggy Genie"
        width={240}
        height={156}
        priority={priority}
        className={`block object-contain dark:hidden ${className}`}
      />
      <Image
        src="/logo-dark.png"
        alt="Twiggy Genie"
        width={240}
        height={156}
        priority={priority}
        className={`hidden object-contain dark:block ${className}`}
      />
    </span>
  );
}
