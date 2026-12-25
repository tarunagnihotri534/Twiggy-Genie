'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { ShieldCheck, Lock, ArrowRight, X } from 'lucide-react';
import { AuthPanel, UserProfile } from '@/components/auth/AuthPanel';
import { MobileShowcase } from './MobileShowcase';

interface LandingScreenProps {
  apiUrl: string;
  onAuthenticated: (token: string, profile: UserProfile) => void;
}

export function LandingScreen({ apiUrl, onAuthenticated }: LandingScreenProps) {
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    if (!apiUrl) return;
    fetch(`${apiUrl}/health`, { method: 'GET' }).catch(() => {});
  }, [apiUrl]);

  useEffect(() => {
    if (!authOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAuthOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authOpen]);

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#f8dca6] via-[#f2c679] to-[#e7ad52] text-zinc-900">
      {/* Concentric decorative arcs across the full orangish canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-48 -left-48 h-[540px] w-[540px] rounded-full border-[56px] border-white/15"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 -top-32 h-[420px] w-[420px] rounded-full border-[42px] border-white/15"
      />

      {/* Top Bar (no theme toggle) */}
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Image
          src="/logo.png"
          alt="Twiggy Genie"
          width={240}
          height={130}
          priority
          className="h-12 w-auto object-contain sm:h-14"
        />

        <button
          type="button"
          onClick={() => setAuthOpen(true)}
          className="inline-flex items-center gap-2 rounded-full bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-white shadow-lg transition hover:bg-zinc-800 sm:text-sm"
        >
          <span>Login to continue</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </header>

      {/* Main Hero + Tilted Mobile Bezels */}
      <main className="relative z-10 mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 pb-16 pt-6 sm:px-6 lg:grid-cols-12 lg:gap-8 lg:pt-10">
        {/* Left Headline & CTA */}
        <section className="space-y-6 lg:col-span-5">
          <div className="space-y-4">
            <h1 className="text-4xl font-extrabold tracking-tight text-white drop-shadow-sm sm:text-5xl lg:text-6xl">
              Order food by just asking
            </h1>

            <p className="max-w-md text-sm font-medium leading-relaxed text-zinc-900/80 sm:text-base">
              Server-enforced allergen and diet checks on every dish, plus an explicit cart preview before you pay.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 text-xs font-medium text-zinc-900">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3.5 py-2 shadow-sm">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
              Allergen &amp; diet guardrails
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3.5 py-2 shadow-sm">
              <Lock className="h-3.5 w-3.5 text-zinc-800" />
              Confirmation before ordering
            </span>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="inline-flex items-center gap-2.5 rounded-2xl bg-zinc-900 px-6 py-3.5 text-sm font-semibold text-white shadow-xl transition hover:bg-zinc-800"
            >
              <span>Login to continue</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>

        {/* Right Fanned Mobile Bezels */}
        <section className="lg:col-span-7">
          <MobileShowcase />
        </section>
      </main>

      {/* Auth Modal: Only shown when user taps "Login to continue" */}
      {authOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={() => setAuthOpen(false)}
        >
          <div
            className="relative w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Close login modal"
              onClick={() => setAuthOpen(false)}
              className="absolute right-3 top-3 z-10 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1.5 text-[var(--fg-muted)] hover:text-[var(--fg)]"
            >
              <X className="h-4 w-4" />
            </button>
            <AuthPanel apiUrl={apiUrl} onAuthenticated={onAuthenticated} />
          </div>
        </div>
      )}
    </div>
  );
}
