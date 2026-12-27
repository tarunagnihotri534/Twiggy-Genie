'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import {
  ShieldCheck,
  Lock,
  ArrowRight,
  Sparkles,
  X,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import type { UserProfile } from '@/components/auth/AuthPanel';
import { MobileShowcase } from './MobileShowcase';

const AuthPanel = dynamic(
  () => import('@/components/auth/AuthPanel').then((m) => m.AuthPanel),
  { ssr: false },
);

interface LandingScreenProps {
  apiUrl: string;
  onAuthenticated: (token: string, profile: UserProfile) => void;
}

export function LandingScreen({ apiUrl, onAuthenticated }: LandingScreenProps) {
  const [authTab, setAuthTab] = useState<'login' | 'quick' | null>(null);

  useEffect(() => {
    if (!apiUrl) return;
    fetch(`${apiUrl}/health`, { method: 'GET' }).catch(() => {});
  }, [apiUrl]);

  useEffect(() => {
    if (!authTab) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAuthTab(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authTab]);

  return (
    <div className="relative flex h-[100dvh] flex-col justify-between overflow-hidden bg-gradient-to-br from-[#f6d598] via-[#f0bf6b] to-[#e4a645] text-zinc-950">
      {/* Subtle concentric decorative arcs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-44 -left-44 h-[460px] w-[460px] rounded-full border-[46px] border-white/15"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-28 -top-28 h-[340px] w-[340px] rounded-full border-[34px] border-white/15"
      />

      {/* Top Bar: Logo aligned to 64px desktop left edge */}
      <header className="relative z-30 flex w-full shrink-0 items-center justify-between px-5 pt-4 sm:px-8 lg:px-16 lg:pt-6">
        <Image
          src="/logo.png"
          alt="Twiggy Genie"
          width={180}
          height={97}
          priority
          style={{ width: 'auto', height: '42px' }}
        />
      </header>

        {/* Text Column: max 45% on desktop, centered on mobile/tablet */}
      <main className="relative z-10 flex w-full min-w-0 max-w-full flex-1 min-h-0 flex-col items-center justify-between gap-2 px-5 py-2 sm:px-8 lg:flex-row lg:items-center lg:justify-center lg:gap-12 lg:px-16 lg:py-0">
        {/* Text Column: max 45% on desktop, centered on mobile/tablet */}
        <section className="relative z-20 flex w-full min-w-0 max-w-full shrink-0 flex-col items-center text-center lg:w-[45%] lg:max-w-[45%] lg:items-start lg:text-left">
          <h1 className="max-w-[560px] text-3xl font-extrabold leading-[1.1] tracking-tight text-zinc-950 sm:text-4xl lg:text-5xl">
            Order food by just asking
          </h1>

          <p className="mt-4 max-w-[520px] text-sm font-medium leading-[1.5] text-zinc-900 sm:text-base xl:mt-[20px]">
            Server-enforced allergen and diet checks on every dish, plus an explicit cart preview before you pay.
          </p>

          {/* Primary & Secondary CTAs (52px height, 12px gap) */}
          <div className="mt-5 flex w-full flex-col gap-[12px] sm:w-auto sm:flex-row sm:items-center xl:mt-[28px]">
            <button
              type="button"
              onClick={() => setAuthTab('login')}
              className="inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-zinc-950 px-6 text-sm font-semibold text-white shadow-lg transition hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 sm:w-auto"
            >
              <span>Login to continue</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setAuthTab('quick')}
              className="inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-zinc-950/25 bg-white/85 px-5 text-sm font-semibold text-zinc-950 shadow-sm transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 sm:w-auto"
            >
              <Sparkles className="h-4 w-4" />
              <span>Try without an account</span>
            </button>
          </div>

          {/* Safety pills */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-[10px] text-xs font-medium text-zinc-900 lg:justify-start xl:mt-[24px]">
            <span className="inline-flex h-[36px] items-center gap-1.5 rounded-full bg-white/85 px-3.5 shadow-sm">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
              Allergen &amp; diet guardrails
            </span>
            <span className="inline-flex h-[36px] items-center gap-1.5 rounded-full bg-white/85 px-3.5 shadow-sm">
              <Lock className="h-3.5 w-3.5 text-zinc-900" />
              Confirm before ordering
            </span>
          </div>
        </section>

        {/* Phone Group: Centered vertically, only hero/viewport edge may crop */}
        <section className="relative z-10 flex w-full min-w-0 flex-1 min-h-0 items-center justify-center">
          <MobileShowcase />
        </section>
      </main>

      {/* Slim Footer Row: 64px side padding on desktop, 24px from bottom */}
      <footer className="relative z-30 flex w-full shrink-0 items-center justify-center px-5 pb-4 text-xs font-medium text-zinc-900/85 sm:px-8 md:justify-end lg:px-16 lg:pb-[24px]">
        <span>Built for India AI Open</span>
      </footer>

      {/* Auth Modal */}
      {authTab && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={() => setAuthTab(null)}
        >
          <div
            className="relative w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Close login modal"
              onClick={() => setAuthTab(null)}
              className="absolute right-3 top-3 z-10 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1.5 text-[var(--fg-muted)] hover:text-[var(--fg)]"
            >
              <X className="h-4 w-4" />
            </button>
            <AuthPanel
              key={authTab}
              initialTab={authTab}
              apiUrl={apiUrl}
              onAuthenticated={onAuthenticated}
            />
          </div>
        </div>
      )}
    </div>
  );
}
