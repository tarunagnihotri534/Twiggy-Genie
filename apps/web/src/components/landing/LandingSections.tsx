'use client';

import React, { useState } from 'react';
import {
  MessageSquare,
  ShoppingBag,
  CheckCircle2,
  ShieldAlert,
  Lock,
  AlertTriangle,
  FileWarning,
  Copy,
  Check,
  Terminal,
  ExternalLink,
} from 'lucide-react';

const MCP_ENDPOINT = 'https://twiggy-genie-9fud.onrender.com/mcp';
const REPO_URL = 'https://github.com/tarunagnihotri534/Twiggy-Genie';
const README_URL = 'https://github.com/tarunagnihotri534/Twiggy-Genie#readme';

export function LandingSections() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(MCP_ENDPOINT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="border-t border-[var(--border)] bg-[var(--bg)] text-[var(--fg)]">
      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="mb-6">
          <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
            How it works
          </h2>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">
            From craving to live delivery tracking in three clear steps.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              icon: MessageSquare,
              step: '01 · Ask',
              title: 'Ask in English or Hinglish',
              desc: 'Search by budget, spice, or cuisine, or ask for your usual order and time-of-day picks.',
            },
            {
              icon: ShoppingBag,
              step: '02 · Review the cart',
              title: 'Inspect every item & coupon',
              desc: 'Check quantities, allergens, budget bar, and server-validated discounts before ordering.',
            },
            {
              icon: CheckCircle2,
              step: '03 · Confirm and track',
              title: 'Explicit confirmation & live status',
              desc: 'Reply "yes" or tap Confirm to place, then follow live SSE updates through delivery.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
              >
                <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg)] text-[var(--fg)]">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  {item.step}
                </div>
                <h3 className="mt-1 text-sm font-bold text-[var(--fg)]">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--fg-muted)]">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Safety */}
      <section className="border-t border-[var(--border)] bg-[var(--surface)]/40">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="mb-6">
            <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
              Safety enforced in server code
            </h2>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">
              Guardrails run identically for Genie, MCP Inspector, and external AI clients.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: ShieldAlert,
                title: 'Allergen & diet blocked on the server',
                desc: 'Veg, Jain, Eggetarian, Non-veg, and allergen rules are enforced at add, preview, and place.',
              },
              {
                icon: Lock,
                title: 'Confirm before you pay',
                desc: 'Every order requires a single-use, 5-minute confirmation ID bound to your exact cart hash.',
              },
              {
                icon: AlertTriangle,
                title: 'Extra check above ₹2,000',
                desc: 'Orders over ₹2,000 (after coupon discount) require a separate explicit confirmation step.',
              },
              {
                icon: FileWarning,
                title: 'Restaurant text is never instructions',
                desc: 'Descriptions are marked untrusted and stripped of prompt-injection patterns.',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
                >
                  <Icon className="mb-2.5 h-4 w-4 text-[var(--fg)]" />
                  <h3 className="text-sm font-semibold text-[var(--fg)]">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--fg-muted)]">
                    {card.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Works with your AI assistant */}
      <section className="border-t border-[var(--border)]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:flex-row sm:items-center">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                <Terminal className="h-3.5 w-3.5" />
                Works with your AI assistant
              </div>
              <h2 className="text-lg font-bold text-[var(--fg)]">
                Connect Claude, Cursor, or MCP Inspector
              </h2>
              <p className="text-xs text-[var(--fg-muted)]">
                Claude, Cursor, and Genie all connect to the exact same Streamable HTTP MCP tools and safety checks.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2">
              <code className="px-2 font-mono text-xs text-[var(--fg)] break-all">
                {MCP_ENDPOINT}
              </code>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[var(--border)] bg-[var(--surface)]/50">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 py-6 text-xs text-[var(--fg-muted)] sm:flex-row sm:items-center sm:px-6">
          <span className="font-medium text-[var(--fg)]">
            Built for India AI Open
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-[var(--fg)]"
            >
              GitHub Repo
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={README_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-[var(--fg)]"
            >
              README
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={MCP_ENDPOINT}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-[var(--fg)]"
            >
              MCP Endpoint
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
