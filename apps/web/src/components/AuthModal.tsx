'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { X, Sparkles } from 'lucide-react';

const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai'];
const DIETS = ['veg', 'jain', 'eggetarian', 'nonveg'] as const;
const ALLERGENS = ['peanut', 'dairy', 'gluten', 'tree_nut', 'soy', 'egg', 'shellfish'];

export interface UserProfile {
  id?: string;
  email?: string;
  city: string;
  diet: string;
  allergens: string[];
  defaultBudget?: number | null;
}

interface AuthModalProps {
  apiUrl: string;
  onAuthenticated: (token: string, profile: UserProfile) => void;
  onClose?: () => void;
  canClose: boolean;
}

export function AuthModal({
  apiUrl,
  onAuthenticated,
  onClose,
  canClose,
}: AuthModalProps) {
  const [mode, setMode] = useState<'quick' | 'login' | 'signup'>('quick');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [diet, setDiet] = useState<string>('veg');
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState<string>('500');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleAllergen = (a: string) => {
    setAllergens((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (mode === 'quick') {
        const res = await fetch(`${apiUrl}/api/eval/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            city,
            diet,
            allergens,
            budget: budget ? Number(budget) : undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? 'Failed to create session');
        onAuthenticated(data.token, {
          city,
          diet,
          allergens,
          defaultBudget: budget ? Number(budget) : null,
        });
      } else if (mode === 'login') {
        const res = await fetch(`${apiUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? 'Login failed');
        onAuthenticated(data.token, data.user);
      } else {
        const res = await fetch(`${apiUrl}/api/auth/signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email,
            password,
            city,
            diet,
            allergens,
            defaultBudget: budget ? Number(budget) : null,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? 'Signup failed');
        onAuthenticated(data.token, data.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-md rounded-2xl border border-[#2a2a2a] bg-[#0a0a0a] p-6 shadow-2xl"
      >
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-black">
              <Sparkles className="h-4 w-4" />
            </div>
            <h2 className="text-base font-semibold tracking-tight text-white">
              Twiggy Genie Profile
            </h2>
          </div>
          {canClose && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-zinc-400 hover:bg-[#1a1a1a] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="mb-5 grid grid-cols-3 gap-1 rounded-xl border border-[#222222] bg-black p-1 text-xs">
          {(['quick', 'login', 'signup'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-lg py-1.5 font-medium capitalize transition ${
                mode === m
                  ? 'bg-white text-black'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {m === 'quick' ? 'Quick Session' : m}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {(mode === 'login' || mode === 'signup') && (
            <>
              <div>
                <label className="mb-1 block text-zinc-400">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-[#262626] bg-black px-3 py-2 text-white outline-none focus:border-white"
                  placeholder="you@example.com"
                />
              </div>
              <div>
                <label className="mb-1 block text-zinc-400">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#262626] bg-black px-3 py-2 text-white outline-none focus:border-white"
                  placeholder="••••••••"
                />
              </div>
            </>
          )}

          {mode !== 'login' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-zinc-400">City</label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-xl border border-[#262626] bg-black px-3 py-2 text-white outline-none focus:border-white"
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">Diet</label>
                  <select
                    value={diet}
                    onChange={(e) => setDiet(e.target.value)}
                    className="w-full rounded-xl border border-[#262626] bg-black px-3 py-2 text-white outline-none focus:border-white"
                  >
                    {DIETS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-zinc-400">Allergens</label>
                <div className="flex flex-wrap gap-1.5">
                  {ALLERGENS.map((a) => {
                    const active = allergens.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => toggleAllergen(a)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
                          active
                            ? 'border-white bg-white text-black font-medium'
                            : 'border-[#262626] bg-black text-zinc-400 hover:border-zinc-500'
                        }`}
                      >
                        {a}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-zinc-400">
                  Default Budget (₹, optional)
                </label>
                <input
                  type="number"
                  min={50}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="w-full rounded-xl border border-[#262626] bg-black px-3 py-2 text-white outline-none focus:border-white"
                />
              </div>
            </>
          )}

          {error && (
            <div className="rounded-xl border border-zinc-600 bg-zinc-900 px-3 py-2 text-zinc-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-white py-2.5 text-xs font-semibold text-black transition hover:bg-zinc-200 disabled:opacity-50"
          >
            {loading ? 'Connecting...' : mode === 'quick' ? 'Start Ordering' : mode === 'login' ? 'Log In' : 'Create Account'}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
