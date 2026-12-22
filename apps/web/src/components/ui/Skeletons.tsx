'use client';

import React from 'react';

export function AppBootSkeleton() {
  return (
    <div className="bg-clean-canvas min-h-screen px-6 py-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="h-8 w-40 animate-pulse rounded-xl bg-[var(--surface-2)]" />
          <div className="h-9 w-9 animate-pulse rounded-xl bg-[var(--surface-2)]" />
        </div>
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="h-12 w-3/4 animate-pulse rounded-xl bg-[var(--surface-2)]" />
            <div className="h-5 w-2/3 animate-pulse rounded-lg bg-[var(--surface-2)]" />
            <div className="h-72 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
          </div>
          <div className="lg:col-span-5">
            <div className="h-96 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function CartSkeleton() {
  return (
    <div className="space-y-3">
      <div className="h-14 animate-pulse rounded-xl bg-[var(--surface-2)]" />
      <div className="h-14 animate-pulse rounded-xl bg-[var(--surface-2)]" />
    </div>
  );
}
