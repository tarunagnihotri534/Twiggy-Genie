'use client';

import React, { useEffect } from 'react';
import { Sparkles, ShieldCheck, Terminal, Lock } from 'lucide-react';
import { BlurText } from '@/components/ui/BlurText';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { AuthPanel, UserProfile } from '@/components/auth/AuthPanel';
import { AnimatedChatDemo } from './AnimatedChatDemo';

interface LandingScreenProps {
  apiUrl: string;
  onAuthenticated: (token: string, profile: UserProfile) => void;
}

export function LandingScreen({ apiUrl, onAuthenticated }: LandingScreenProps) {
  useEffect(() => {
    if (!apiUrl) return;
    fetch(`${apiUrl}/health`, { method: 'GET' }).catch(() => {});
  }, [apiUrl]);

  return (
    <div className="bg-clean-canvas min-h-screen">
      {/* Top Bar */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)]">
            <Sparkles className="h-4 w-4" />
          </div>
          <span className="text-sm font-bold tracking-tight text-[var(--fg)]">
            TWIGGY GENIE
          </span>
        </div>
        <ThemeToggle />
      </header>

      {/* Main Split Layout: Desktop 60/40, Mobile Stacked (Hero first, then Auth) */}
      <main className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-8 px-4 pb-12 pt-4 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-10 lg:pt-8">
        {/* Left 60% (7 of 12 cols) */}
        <section className="space-y-6 lg:col-span-7">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-[11px] font-medium text-[var(--fg-muted)]">
              <Terminal className="h-3 w-3 text-[var(--fg)]" />
              MCP-Powered Food Concierge
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-[var(--fg)] sm:text-5xl">
              <BlurText text="Order food by just asking" />
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-[var(--fg-muted)] sm:text-base">
              Server-enforced allergen and diet checks on every dish, plus an explicit cart preview before you pay.
            </p>
          </div>

          {/* Trust Pills */}
          <div className="flex flex-wrap gap-2 text-xs text-[var(--fg-muted)]">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--fg)]" />
              Allergen &amp; diet guardrails
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5">
              <Lock className="h-3.5 w-3.5 text-[var(--fg)]" />
              Confirmation required before ordering
            </span>
          </div>

          {/* Looping Animated Chat Demo (compact on mobile, full on desktop) */}
          <AnimatedChatDemo />
        </section>

        {/* Right 40% (5 of 12 cols): Auth Panel always visible on first load */}
        <section className="lg:col-span-5">
          <AuthPanel apiUrl={apiUrl} onAuthenticated={onAuthenticated} />
        </section>
      </main>
    </div>
  );
}
