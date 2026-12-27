'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff, ArrowRight, ArrowLeft, Loader2 } from 'lucide-react';
import { ProfileFields, ProfileDraft } from './ProfileFields';
import { GuardrailPreviewCard } from './GuardrailPreviewCard';

export interface UserProfile {
  id?: string;
  name?: string;
  email?: string;
  city: string;
  diet: string;
  allergens: string[];
  defaultBudget?: number | null;
}

interface AuthPanelProps {
  apiUrl: string;
  onAuthenticated: (token: string, profile: UserProfile) => void;
  initialTab?: AuthTab;
}

type AuthTab = 'login' | 'signup' | 'quick';

export function AuthPanel({
  apiUrl,
  onAuthenticated,
  initialTab = 'login',
}: AuthPanelProps) {
  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [signupStep, setSignupStep] = useState<1 | 2>(1);

  // Login / Signup Step 1
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Profile fields (Signup Step 2 & Quick Session)
  const [profileDraft, setProfileDraft] = useState<ProfileDraft>({
    city: 'Bengaluru',
    diet: 'veg',
    allergens: [],
    defaultBudget: 500,
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isNetworkError, setIsNetworkError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [wakingKitchen, setWakingKitchen] = useState(false);

  const fetchWithWakeRetry = async (url: string, init: RequestInit): Promise<Response> => {
    const timer = setTimeout(() => setWakingKitchen(true), 2000);
    try {
      const res = await fetch(url, init);
      if (res.status >= 502 && res.status <= 504) {
        await new Promise((r) => setTimeout(r, 2000));
        return await fetch(url, init);
      }
      return res;
    } catch {
      setWakingKitchen(true);
      await new Promise((r) => setTimeout(r, 2000));
      return await fetch(url, init);
    } finally {
      clearTimeout(timer);
      setWakingKitchen(false);
    }
  };

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setSignupStep(1);
    setFieldErrors({});
    setFormError(null);
    setIsNetworkError(false);
  };

  const formatRequestError = (err: unknown, fallback: string) => {
    const msg = err instanceof Error ? err.message : '';
    const isNet =
      err instanceof TypeError ||
      /failed to fetch|networkerror|load failed|network request failed/i.test(msg);
    if (isNet) {
      setIsNetworkError(true);
      return "Can't reach the server. It may be waking up, please retry in a few seconds";
    }
    setIsNetworkError(false);
    return msg || fallback;
  };

  const renderFormError = (onRetry: () => void) =>
    formError ? (
      <div
        role="alert"
        className="flex items-center justify-between gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-400"
      >
        <span>{formError}</span>
        {isNetworkError && (
          <button
            type="button"
            onClick={onRetry}
            disabled={loading}
            className="shrink-0 rounded-lg border border-red-400/50 px-2.5 py-1 text-[11px] font-semibold text-red-300 hover:bg-red-500/20"
          >
            Retry
          </button>
        )}
      </div>
    ) : null;

  const validateStep1 = (): boolean => {
    const errs: Record<string, string> = {};
    if (tab === 'signup' && name.trim().length < 2) {
      errs.name = 'Enter your name (at least 2 characters).';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = 'Enter a valid email address.';
    }
    if (password.length < 6) {
      errs.password = 'Password must be at least 6 characters.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const submitLogin = async () => {
    setFormError(null);
    setIsNetworkError(false);
    if (!validateStep1()) return;
    if (!apiUrl) {
      setIsNetworkError(true);
      setFormError('API URL is not configured. Check NEXT_PUBLIC_API_URL in Vercel.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetchWithWakeRetry(`${apiUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Invalid email or password');

      const savedName =
        localStorage.getItem(`twiggy_name_${email.trim().toLowerCase()}`) ||
        email.trim().split('@')[0];

      onAuthenticated(data.token, {
        ...data.user,
        name: savedName,
      });
    } catch (err) {
      setFormError(formatRequestError(err, 'Login failed'));
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitLogin();
  };

  const handleSignupNext = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setIsNetworkError(false);
    if (!validateStep1()) return;
    setSignupStep(2);
  };

  const submitSignup = async () => {
    setFormError(null);
    setIsNetworkError(false);
    if (!apiUrl) {
      setIsNetworkError(true);
      setFormError('API URL is not configured. Check NEXT_PUBLIC_API_URL in Vercel.');
      return;
    }
    setLoading(true);
    try {
      const cleanEmail = email.trim();
      const res = await fetchWithWakeRetry(`${apiUrl}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          password,
          city: profileDraft.city,
          diet: profileDraft.diet,
          allergens: profileDraft.allergens,
          defaultBudget: profileDraft.defaultBudget,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Signup failed');

      const cleanName = name.trim() || cleanEmail.split('@')[0];
      localStorage.setItem(`twiggy_name_${cleanEmail.toLowerCase()}`, cleanName);

      onAuthenticated(data.token, {
        ...data.user,
        name: cleanName,
      });
    } catch (err) {
      setFormError(formatRequestError(err, 'Signup failed'));
    } finally {
      setLoading(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitSignup();
  };

  const submitQuickSession = async () => {
    setFormError(null);
    setIsNetworkError(false);
    if (!apiUrl) {
      setIsNetworkError(true);
      setFormError('API URL is not configured. Check NEXT_PUBLIC_API_URL in Vercel.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetchWithWakeRetry(`${apiUrl}/api/eval/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          city: profileDraft.city,
          diet: profileDraft.diet,
          allergens: profileDraft.allergens,
          budget: profileDraft.defaultBudget,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to start guest session');

      onAuthenticated(data.token, {
        name: 'Guest',
        city: profileDraft.city,
        diet: profileDraft.diet,
        allergens: profileDraft.allergens,
        defaultBudget: profileDraft.defaultBudget,
      });
    } catch (err) {
      setFormError(formatRequestError(err, 'Could not start session'));
    } finally {
      setLoading(false);
    }
  };

  const handleQuickSession = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitQuickSession();
  };

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl sm:p-6">
      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Authentication mode"
        className="mb-5 grid grid-cols-3 gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-1 text-xs"
      >
        {(
          [
            { id: 'login', label: 'Login' },
            { id: 'signup', label: 'Sign up' },
            { id: 'quick', label: 'Quick Session' },
          ] as const
        ).map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchTab(t.id)}
              className={`rounded-lg py-2 font-medium transition ${
                active
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {wakingKitchen && (
        <div className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
          Waking the kitchen, one moment...
        </div>
      )}

      <AnimatePresence mode="wait">
        {/* LOGIN TAB */}
        {tab === 'login' && (
          <motion.form
            key="login"
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 6 }}
            transition={{ duration: 0.16 }}
            onSubmit={handleLogin}
            noValidate
            className="space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-[var(--fg)]">
                Welcome back
              </h2>
              <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                Sign in to access your saved diet profile, cart, and orders.
              </p>
            </div>

            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-xs font-medium text-[var(--fg-muted)]"
              >
                Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-xs text-[var(--fg)] outline-none transition focus:border-[var(--accent)]"
              />
              {fieldErrors.email && (
                <p className="mt-1 text-[11px] text-red-400">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-medium text-[var(--fg-muted)]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] py-2.5 pl-3 pr-10 text-xs text-[var(--fg)] outline-none transition focus:border-[var(--accent)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--fg-muted)] hover:text-[var(--fg)]"
                >
                  {showPassword ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="mt-1 text-[11px] text-red-400">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            {renderFormError(submitLogin)}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-2.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90 disabled:opacity-50"
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {loading ? 'Signing in...' : 'Log In'}
            </button>
          </motion.form>
        )}

        {/* SIGNUP TAB (2-STEP) */}
        {tab === 'signup' && (
          <motion.div
            key={`signup-${signupStep}`}
            initial={{ opacity: 0, x: 6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -6 }}
            transition={{ duration: 0.16 }}
            className="space-y-4"
          >
            {/* Progress Bar */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="font-medium text-[var(--fg)]">
                  {signupStep === 1 ? 'Create account' : 'Set food guardrails'}
                </span>
                <span className="font-mono text-[var(--fg-muted)]">
                  Step {signupStep} of 2
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
                <motion.div
                  className="h-full bg-[var(--accent)]"
                  initial={false}
                  animate={{ width: signupStep === 1 ? '50%' : '100%' }}
                  transition={{ duration: 0.25 }}
                />
              </div>
            </div>

            {signupStep === 1 ? (
              <form onSubmit={handleSignupNext} noValidate className="space-y-3.5">
                <div>
                  <label
                    htmlFor="signup-name"
                    className="mb-1 block text-xs font-medium text-[var(--fg-muted)]"
                  >
                    Name
                  </label>
                  <input
                    id="signup-name"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Tarun"
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-xs text-[var(--fg)] outline-none transition focus:border-[var(--accent)]"
                  />
                  {fieldErrors.name && (
                    <p className="mt-1 text-[11px] text-red-400">{fieldErrors.name}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="signup-email"
                    className="mb-1 block text-xs font-medium text-[var(--fg-muted)]"
                  >
                    Email
                  </label>
                  <input
                    id="signup-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-xs text-[var(--fg)] outline-none transition focus:border-[var(--accent)]"
                  />
                  {fieldErrors.email && (
                    <p className="mt-1 text-[11px] text-red-400">{fieldErrors.email}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="signup-password"
                    className="mb-1 block text-xs font-medium text-[var(--fg-muted)]"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="signup-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] py-2.5 pl-3 pr-10 text-xs text-[var(--fg)] outline-none transition focus:border-[var(--accent)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p className="mt-1 text-[11px] text-red-400">
                      {fieldErrors.password}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] py-2.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90"
                >
                  Continue to Profile
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleSignupSubmit} className="space-y-4">
                <ProfileFields
                  value={profileDraft}
                  onChange={setProfileDraft}
                  idPrefix="signup"
                />
                <GuardrailPreviewCard profile={profileDraft} />

                {renderFormError(submitSignup)}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSignupStep(1)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--fg)] hover:border-[var(--border-strong)]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-2.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90 disabled:opacity-50"
                  >
                    {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {loading ? 'Creating account...' : 'Create Account'}
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        )}

        {/* QUICK SESSION TAB */}
        {tab === 'quick' && (
          <motion.form
            key="quick"
            initial={{ opacity: 0, x: 6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -6 }}
            transition={{ duration: 0.16 }}
            onSubmit={handleQuickSession}
            className="space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-[var(--fg)]">
                Try without an account
              </h2>
              <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                Instant guest session with full server-side diet and allergen guardrails.
              </p>
            </div>

            <ProfileFields
              value={profileDraft}
              onChange={setProfileDraft}
              idPrefix="quick"
            />
            <GuardrailPreviewCard profile={profileDraft} />

            {renderFormError(submitQuickSession)}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-2.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90 disabled:opacity-50"
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {loading ? 'Starting guest session...' : 'Start Ordering'}
            </button>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
