'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import { ShieldCheck, Lock, ArrowRight, Sparkles, X } from 'lucide-react';
import { AuthPanel, UserProfile } from '@/components/auth/AuthPanel';
import { MobileShowcase } from './MobileShowcase';

const LandingSections = dynamic(
  () => import('./LandingSections').then((m) => m.LandingSections),
  {
    ssr: false,
    loading: () => <div className="h-48 bg-[var(--bg)]" />,
  },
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
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)]">
      {/* Above-the-fold Warm Amber Hero */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#f6d598] via-[#f0bf6b] to-[#e4a645] text-zinc-950">
        {/* Subtle concentric decorative arcs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-44 -left-44 h-[480px] w-[480px] rounded-full border-[48px] border-white/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-28 -top-28 h-[360px] w-[360px] rounded-full border-[36px] border-white/15"
        />

        {/* Top Bar: Logo only */}
        <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Image
            src="/logo.png"
            alt="Twiggy Genie"
            width={240}
            height={130}
            priority
            className="h-11 w-auto object-contain sm:h-13"
          />
        </header>

        {/* Main Hero + Slim Phone Mockups */}
        <main className="relative z-10 mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-4 pb-14 pt-4 sm:px-6 lg:grid-cols-12 lg:gap-8 lg:pb-16 lg:pt-8">
          {/* Left Headline & Two CTAs */}
          <section className="space-y-5 lg:col-span-5">
            <div className="space-y-3">
              <h1 className="text-3xl font-extrabold tracking-tight text-zinc-950 sm:text-5xl">
                Order food by just asking
              </h1>

              <p className="max-w-md text-sm font-medium leading-relaxed text-zinc-900 sm:text-base">
                Server-enforced allergen and diet checks on every dish, plus an explicit cart preview before you pay.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 text-xs font-medium text-zinc-900">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 shadow-sm">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                Allergen &amp; diet guardrails
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 shadow-sm">
                <Lock className="h-3.5 w-3.5 text-zinc-900" />
                Confirm before ordering
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setAuthTab('login')}
                className="inline-flex items-center gap-2 rounded-2xl bg-zinc-950 px-5 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950"
              >
                <span>Login to continue</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setAuthTab('quick')}
                className="inline-flex items-center gap-2 rounded-2xl border border-zinc-950/25 bg-white/85 px-5 py-3 text-sm font-semibold text-zinc-950 shadow-sm transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950"
              >
                <Sparkles className="h-4 w-4" />
                <span>Try without an account</span>
              </button>
            </div>
          </section>

          {/* Right Slim Phone Mockups */}
          <section className="lg:col-span-7">
            <MobileShowcase />
          </section>
        </main>
      </div>

      {/* Lazy-loaded Below-the-fold Sections */}
      <LandingSections />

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
