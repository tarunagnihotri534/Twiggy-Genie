'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowUp,
  Sparkles,
  User,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  LogOut,
} from 'lucide-react';
import { BlurText } from '@/components/ui/BlurText';
import { ShinyBadge } from '@/components/ui/ShinyBadge';
import { ToolCallCard } from '@/components/ToolCallCard';
import { CartPanel, CartData, OrderData } from '@/components/CartPanel';
import { AuthModal, UserProfile } from '@/components/AuthModal';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

const QUICK_PROMPTS = [
  'Spicy veg under ₹300 arriving in 30 mins',
  'Get me a light Jain lunch',
  'Something nice',
  'Order 10 paneer biryanis for the office',
];

export default function HomePage() {
  const [token, setToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [cart, setCart] = useState<CartData | null>(null);
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [voiceOutput, setVoiceOutput] = useState(false);
  const [listening, setListening] = useState(false);
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    const savedToken = localStorage.getItem('twiggy_token');
    const savedProfile = localStorage.getItem('twiggy_profile');
    if (savedToken && savedProfile) {
      setToken(savedToken);
      try {
        setProfile(JSON.parse(savedProfile));
      } catch {
        setShowAuthModal(true);
      }
    } else {
      setShowAuthModal(true);
    }
  }, []);

  const refreshCommerceState = useCallback(async () => {
    if (!token) return;
    try {
      const [cartRes, ordersRes] = await Promise.all([
        fetch(`${API_URL}/api/cart`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/api/orders`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      if (cartRes.ok) {
        const c = await cartRes.json();
        setCart(c.cart);
      }
      if (ordersRes.ok) {
        const o = await ordersRes.json();
        setOrders(o.orders ?? []);
      }
    } catch {
      // ignore transient network errors
    }
  }, [token]);

  useEffect(() => {
    refreshCommerceState();
    const id = setInterval(refreshCommerceState, 10_000);
    return () => clearInterval(id);
  }, [refreshCommerceState]);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: '/api/chat',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: token ? { token } : undefined,
      }),
    [token],
  );

  const {
    messages,
    sendMessage,
    status,
    setMessages,
  } = useChat({
    transport,
    onFinish: ({ message }) => {
      refreshCommerceState();
      if (voiceOutput && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const text = (message.parts ?? [])
          .filter((p: any) => p.type === 'text')
          .map((p: any) => p.text)
          .join(' ')
          .trim();
        if (text) {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(text);
          window.speechSynthesis.speak(utter);
        }
      }
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !token || status === 'submitted' || status === 'streaming') return;
    sendMessage({ text: input });
    setInput('');
  };

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages, status]);

  const handleAuthenticated = (newToken: string, newProfile: UserProfile) => {
    setToken(newToken);
    setProfile(newProfile);
    localStorage.setItem('twiggy_token', newToken);
    localStorage.setItem('twiggy_profile', JSON.stringify(newProfile));
    setShowAuthModal(false);
    setMessages([]);
  };

  const handleLogout = () => {
    localStorage.removeItem('twiggy_token');
    localStorage.removeItem('twiggy_profile');
    setToken(null);
    setProfile(null);
    setCart(null);
    setOrders([]);
    setMessages([]);
    setShowAuthModal(true);
  };

  const handleUpdateQty = async (dishId: string, quantity: number) => {
    if (!token) return;
    await fetch(`${API_URL}/api/cart/items/${dishId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ quantity }),
    });
    refreshCommerceState();
  };

  const handleClearCart = async () => {
    if (!token) return;
    await fetch(`${API_URL}/api/cart`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    refreshCommerceState();
  };

  const handleCancelOrder = async (orderId: string) => {
    if (!token) return;
    await fetch(`${API_URL}/api/orders/${orderId}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    refreshCommerceState();
  };

  const toggleMic = () => {
    if (typeof window === 'undefined') return;
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const rec = new SpeechRecognition();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        sendMessage({ text: transcript });
      }
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  // Detect if latest preview_order is still pending confirmation
  const hasPendingPreview = (() => {
    let pending = false;
    for (const m of messages) {
      const parts = (m as any).parts ?? [];
      for (const p of parts) {
        if (typeof p?.type === 'string' && p.type.startsWith('tool-') && p.state === 'output-available') {
          const toolName = p.type.slice('tool-'.length);
          if (toolName === 'preview_order' && !p.output?.isError) {
            pending = true;
          } else if (toolName === 'place_order' || toolName === 'add_to_cart') {
            pending = false;
          }
        }
      }
    }
    return pending;
  })();

  const isLoading = status === 'submitted' || status === 'streaming';

  return (
    <div className="bg-monochrome-grid flex h-screen flex-col overflow-hidden bg-black text-white">
      {/* Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#1f1f1f] bg-black/90 px-5 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-black">
            <Sparkles className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-white">
            TWIGGY GENIE
          </span>
          <span className="hidden items-center gap-1.5 rounded-full border border-[#262626] bg-[#0c0c0c] px-2.5 py-0.5 text-[10px] font-mono text-zinc-400 sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-white" />
            MCP /streamable-http
          </span>
        </div>

        <div className="flex items-center gap-2">
          {profile && (
            <div className="hidden items-center gap-1.5 md:flex">
              <ShinyBadge>{profile.city}</ShinyBadge>
              <ShinyBadge variant="inverted">{profile.diet}</ShinyBadge>
              {profile.allergens.length > 0 && (
                <ShinyBadge>no {profile.allergens.join(', ')}</ShinyBadge>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setVoiceOutput((v) => !v)}
            className="rounded-lg border border-[#262626] bg-[#0a0a0a] p-2 text-zinc-400 transition hover:border-white/40 hover:text-white"
            title={voiceOutput ? 'Mute voice replies' : 'Speak Genie replies'}
          >
            {voiceOutput ? <Volume2 className="h-3.5 w-3.5 text-white" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#262626] bg-[#0a0a0a] px-3 py-1.5 text-xs text-zinc-200 transition hover:border-white/40 hover:text-white"
          >
            <User className="h-3.5 w-3.5" />
            Profile
          </button>

          {token && (
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-[#262626] bg-[#0a0a0a] p-2 text-zinc-400 transition hover:border-white/40 hover:text-white"
              title="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* Main Split View */}
      <main className="mx-auto grid min-h-0 w-full max-w-7xl flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        {/* Chat Column */}
        <section className="flex min-h-0 flex-col rounded-2xl border border-[#222222] bg-[#070707]/95 lg:col-span-8">
          <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-5">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center py-10 text-center">
                <div className="mb-3 rounded-full border border-[#262626] bg-[#101010] px-3 py-1 text-[11px] font-mono text-zinc-400">
                  CONCIERGE READY
                </div>
                <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  <BlurText text="What are you craving today?" />
                </h1>
                <p className="mt-2 max-w-md text-xs text-zinc-400">
                  Genie searches live menus, enforces your diet and allergen guardrails on the server, and previews every order before placing it.
                </p>

                <div className="mt-6 flex max-w-xl flex-wrap justify-center gap-2">
                  {QUICK_PROMPTS.map((q) => (
                    <motion.button
                      key={q}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      disabled={!token}
                      onClick={() => sendMessage({ text: q })}
                      className="rounded-full border border-[#262626] bg-[#0e0e0e] px-3.5 py-2 text-xs text-zinc-300 transition hover:border-white/50 hover:text-white disabled:opacity-40"
                    >
                      {q}
                    </motion.button>
                  ))}
                </div>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {messages.map((m) => {
                  const isUser = m.role === 'user';
                  const parts = (m as any).parts as Array<any> | undefined;

                  return (
                    <motion.div
                      key={m.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <span className="mb-1 px-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        {isUser ? 'You' : 'Genie'}
                      </span>

                      {parts && parts.length > 0 ? (
                        <div className={`max-w-[85%] space-y-1.5 ${isUser ? 'items-end' : 'items-start'}`}>
                          {parts.map((part, idx) => {
                            if (part.type === 'text' && part.text) {
                              return (
                                <div
                                  key={idx}
                                  className={`whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                                    isUser
                                      ? 'bg-white text-black font-medium'
                                      : 'border border-[#222222] bg-[#101010] text-zinc-100'
                                  }`}
                                >
                                  {part.text}
                                </div>
                              );
                            }
                            if (typeof part.type === 'string' && part.type.startsWith('tool-')) {
                              const toolName = part.type.slice('tool-'.length);
                              const mappedState =
                                part.state === 'output-available' || part.state === 'output-error'
                                  ? 'result'
                                  : 'call';
                              return (
                                <ToolCallCard
                                  key={part.toolCallId ?? idx}
                                  toolName={toolName}
                                  state={mappedState}
                                  args={part.input}
                                  result={part.output ?? (part.errorText ? { isError: true, error: part.errorText } : undefined)}
                                />
                              );
                            }
                            return null;
                          })}
                        </div>
                      ) : null}
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            )}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-[#1e1e1e] bg-[#050505] p-3"
          >
            <div className="flex items-center gap-2 rounded-full border border-[#2a2a2a] bg-[#0d0d0d] px-3 py-1.5 focus-within:border-white/60">
              <button
                type="button"
                onClick={toggleMic}
                disabled={!token}
                className={`rounded-full p-2 transition ${
                  listening
                    ? 'bg-white text-black'
                    : 'text-zinc-400 hover:bg-[#1a1a1a] hover:text-white'
                }`}
                title="Voice input (Web Speech API)"
              >
                {listening ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
              </button>

              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={!token || isLoading}
                placeholder={
                  token
                    ? 'Ask Genie to find dishes, edit your cart, or confirm an order...'
                    : 'Set up your profile to start ordering...'
                }
                className="flex-1 bg-transparent px-2 text-sm text-white placeholder-zinc-500 outline-none"
              />

              <button
                type="submit"
                disabled={!token || isLoading || !input.trim()}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-black transition hover:bg-zinc-200 disabled:opacity-30"
                aria-label="Send message"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            </div>
          </form>
        </section>

        {/* Cart & Orders Column */}
        <aside className="min-h-0 lg:col-span-4">
          <CartPanel
            cart={cart}
            orders={orders}
            onUpdateQty={handleUpdateQty}
            onClearCart={handleClearCart}
            onQuickConfirm={() => sendMessage({ text: 'yes' })}
            onCancelOrder={handleCancelOrder}
            hasPendingPreview={hasPendingPreview}
          />
        </aside>
      </main>

      {showAuthModal && (
        <AuthModal
          apiUrl={API_URL}
          onAuthenticated={handleAuthenticated}
          onClose={() => setShowAuthModal(false)}
          canClose={Boolean(token)}
        />
      )}
    </div>
  );
}
