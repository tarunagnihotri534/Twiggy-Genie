'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowUp,
  Sparkles,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Menu,
  ShoppingBag,
  X,
} from 'lucide-react';
import { BlurText } from '@/components/ui/BlurText';
import { ToolCallCard } from '@/components/ToolCallCard';
import { CartPanel, CartData, OrderData } from '@/components/CartPanel';
import { UserProfile } from '@/components/auth/AuthPanel';
import { LeftSidebar } from './LeftSidebar';
import { EditProfileModal } from './EditProfileModal';
import { useToast } from '@/components/ui/ToastProvider';

const STARTER_CHIPS = [
  'Spicy under ₹300',
  'Something Jain for 2',
  'Track my order',
  'Light veg lunch',
];

interface ChatWorkspaceProps {
  apiUrl: string;
  token: string;
  profile: UserProfile;
  onProfileUpdated: (next: UserProfile) => void;
  onLogout: () => void;
}

export function ChatWorkspace({
  apiUrl,
  token,
  profile,
  onProfileUpdated,
  onLogout,
}: ChatWorkspaceProps) {
  const { showToast } = useToast();
  const [cart, setCart] = useState<CartData | null>(null);
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [voiceOutput, setVoiceOutput] = useState(false);
  const [listening, setListening] = useState(false);
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  const refreshCommerceState = useCallback(async () => {
    try {
      const [cartRes, ordersRes] = await Promise.all([
        fetch(`${apiUrl}/api/cart`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${apiUrl}/api/orders`, {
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
      // ignore transient errors
    }
  }, [apiUrl, token]);

  useEffect(() => {
    refreshCommerceState();
    const id = setInterval(refreshCommerceState, 10_000);
    return () => clearInterval(id);
  }, [refreshCommerceState]);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: '/api/chat',
        headers: { Authorization: `Bearer ${token}` },
        body: { token },
      }),
    [token],
  );

  const { messages, sendMessage, status, setMessages } = useChat({
    transport,
    onFinish: ({ message }) => {
      refreshCommerceState();
      if (
        voiceOutput &&
        typeof window !== 'undefined' &&
        'speechSynthesis' in window
      ) {
        const text = (message.parts ?? [])
          .filter((p: any) => p.type === 'text')
          .map((p: any) => p.text)
          .join(' ')
          .trim();
        if (text) {
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
        }
      }
    },
  });

  const isLoading = status === 'submitted' || status === 'streaming';

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, status]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    sendMessage({ text: input });
    setInput('');
  };

  const handleUpdateQty = async (dishId: string, quantity: number) => {
    const res = await fetch(`${apiUrl}/api/cart/items/${dishId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ quantity: Math.max(0, quantity) }),
    });
    if (res.ok) {
      const data = await res.json();
      setCart(data.cart);
    }
  };

  const handleClearCart = async () => {
    const res = await fetch(`${apiUrl}/api/cart`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setCart(data.cart);
      showToast('Cart cleared', 'info');
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    const res = await fetch(`${apiUrl}/api/orders/${orderId}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast('Order cancelled', 'info');
      refreshCommerceState();
    } else {
      showToast('Unable to cancel order in current stage', 'error');
    }
  };

  const toggleVoiceInput = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showToast('Voice input is not supported in this browser', 'error');
      return;
    }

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

  const hasPendingPreview = (() => {
    let pending = false;
    for (const m of messages) {
      const parts = (m as any).parts ?? [];
      for (const p of parts) {
        if (
          typeof p?.type === 'string' &&
          p.type.startsWith('tool-') &&
          p.state === 'output-available'
        ) {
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

  const cartCount = (cart?.items ?? []).reduce((s, i) => s + i.quantity, 0);

  return (
    <div className="bg-clean-canvas flex h-screen flex-col overflow-hidden lg:flex-row">
      {/* Desktop Left Sidebar */}
      <div className="hidden w-64 shrink-0 lg:block">
        <LeftSidebar
          profile={profile}
          orders={orders}
          onEditProfile={() => setShowEditProfile(true)}
          onNewChat={() => setMessages([])}
          onLogout={onLogout}
          onTrackOrderPrompt={(orderId) =>
            sendMessage({ text: `Track order ${orderId}` })
          }
        />
      </div>

      {/* Mobile Header */}
      <header className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          aria-label="Open menu"
          className="rounded-lg border border-[var(--border)] p-2 text-[var(--fg)]"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-fg)]">
            <Sparkles className="h-3.5 w-3.5" />
          </div>
          <span className="text-xs font-bold tracking-tight text-[var(--fg)]">
            TWIGGY GENIE
          </span>
        </div>

        <button
          type="button"
          onClick={() => setMobileCartOpen(true)}
          aria-label="Open cart"
          className="relative rounded-lg border border-[var(--border)] p-2 text-[var(--fg)]"
        >
          <ShoppingBag className="h-4 w-4" />
          {cartCount > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-bold text-[var(--accent-fg)]">
              {cartCount}
            </span>
          )}
        </button>
      </header>

      {/* Main Chat Area */}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Subtle context bar */}
        <div className="hidden items-center justify-between border-b border-[var(--border)] bg-[var(--surface)]/70 px-6 py-2.5 text-xs lg:flex">
          <span className="text-[var(--fg-muted)]">
            Active guardrails:{' '}
            <span className="font-medium capitalize text-[var(--fg)]">
              {profile.diet}
            </span>
            {profile.allergens.length > 0 &&
              ` · No ${profile.allergens.join(', ')}`}
            {` · ${profile.city}`}
          </span>
          <button
            type="button"
            onClick={() => setVoiceOutput((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg)]"
          >
            {voiceOutput ? (
              <Volume2 className="h-3.5 w-3.5 text-[var(--fg)]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            {voiceOutput ? 'Voice On' : 'Voice Off'}
          </button>
        </div>

        {/* Messages */}
        <div
          ref={scrollRef}
          className="flex-1 space-y-4 overflow-y-auto px-4 py-6 sm:px-6"
        >
          {messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center text-center">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
                <Sparkles className="h-5 w-5 text-[var(--fg)]" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)] sm:text-3xl">
                <BlurText text="What are you craving today?" />
              </h1>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-[var(--fg-muted)]">
                Every dish is checked against your {profile.diet} diet
                {profile.allergens.length > 0
                  ? ` and ${profile.allergens.join(', ')} allergies`
                  : ''}
                . You will always see a cart preview before ordering.
              </p>

              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {STARTER_CHIPS.map((chip) => (
                  <motion.button
                    key={chip}
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    onClick={() => sendMessage({ text: chip })}
                    className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--fg)] transition hover:border-[var(--border-strong)]"
                  >
                    {chip}
                  </motion.button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-4">
              {messages.map((m) => {
                const isUser = m.role === 'user';
                const parts = (m as any).parts as any[] | undefined;

                return (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {parts && parts.length > 0 ? (
                      <div
                        className={`max-w-[88%] space-y-1.5 ${
                          isUser ? 'items-end' : 'items-start'
                        }`}
                      >
                        {parts.map((part, idx) => {
                          if (part.type === 'text' && part.text) {
                            return (
                              <div
                                key={idx}
                                className={`whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                                  isUser
                                    ? 'bg-[var(--accent)] font-medium text-[var(--accent-fg)]'
                                    : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]'
                                }`}
                              >
                                {part.text}
                              </div>
                            );
                          }
                          if (
                            typeof part.type === 'string' &&
                            part.type.startsWith('tool-')
                          ) {
                            const toolName = part.type.slice('tool-'.length);
                            const mappedState =
                              part.state === 'output-available' ||
                              part.state === 'output-error'
                                ? 'result'
                                : 'call';
                            return (
                              <ToolCallCard
                                key={part.toolCallId ?? idx}
                                toolName={toolName}
                                state={mappedState}
                                args={part.input}
                                result={
                                  part.output ??
                                  (part.errorText
                                    ? { isError: true, error: part.errorText }
                                    : undefined)
                                }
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

              {isLoading && (
                <div className="flex items-center gap-2 text-xs text-[var(--fg-muted)]">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--fg)]" />
                  Genie is thinking...
                </div>
              )}
            </div>
          )}
        </div>

        {/* Input Bar */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-[var(--border)] bg-[var(--surface)] p-3 sm:p-4"
        >
          <div className="mx-auto flex max-w-3xl items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-1.5 focus-within:border-[var(--accent)]">
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={listening ? 'Stop voice input' : 'Start voice input'}
              className={`rounded-xl p-2 transition ${
                listening
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
              }`}
            >
              {listening ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>

            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isLoading}
              aria-label="Message Twiggy Genie"
              placeholder="Ask Genie for food, edits ('make it two'), or reply 'yes' to order..."
              className="flex-1 bg-transparent px-2 py-2 text-sm text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:outline-none"
            />

            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              aria-label="Send message"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] transition hover:opacity-90 disabled:opacity-40"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
        </form>
      </main>

      {/* Desktop Right Cart Panel */}
      <div className="hidden w-80 shrink-0 border-l border-[var(--border)] bg-[var(--surface)]/50 p-4 lg:block xl:w-96">
        <CartPanel
          cart={cart}
          orders={orders}
          onUpdateQty={handleUpdateQty}
          onClearCart={handleClearCart}
          onQuickConfirm={() => sendMessage({ text: 'yes' })}
          onCancelOrder={handleCancelOrder}
          hasPendingPreview={hasPendingPreview}
        />
      </div>

      {/* Mobile Left Sidebar Drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileNavOpen(false)}
              className="fixed inset-0 bg-black/60"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2 }}
              className="relative z-10 w-72 max-w-[85vw]"
            >
              <LeftSidebar
                profile={profile}
                orders={orders}
                onEditProfile={() => {
                  setMobileNavOpen(false);
                  setShowEditProfile(true);
                }}
                onNewChat={() => {
                  setMessages([]);
                  setMobileNavOpen(false);
                }}
                onLogout={onLogout}
                onTrackOrderPrompt={(orderId) => {
                  setMobileNavOpen(false);
                  sendMessage({ text: `Track order ${orderId}` });
                }}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Mobile Right Cart Drawer */}
      <AnimatePresence>
        {mobileCartOpen && (
          <div className="fixed inset-0 z-50 flex justify-end lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileCartOpen(false)}
              className="fixed inset-0 bg-black/60"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.2 }}
              className="relative z-10 flex w-80 max-w-[90vw] flex-col bg-[var(--surface)] p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--fg)]">
                  Cart &amp; Orders
                </span>
                <button
                  type="button"
                  onClick={() => setMobileCartOpen(false)}
                  aria-label="Close cart"
                  className="rounded-lg p-1 text-[var(--fg-muted)] hover:text-[var(--fg)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <CartPanel
                  cart={cart}
                  orders={orders}
                  onUpdateQty={handleUpdateQty}
                  onClearCart={handleClearCart}
                  onQuickConfirm={() => {
                    setMobileCartOpen(false);
                    sendMessage({ text: 'yes' });
                  }}
                  onCancelOrder={handleCancelOrder}
                  hasPendingPreview={hasPendingPreview}
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Profile Modal */}
      {showEditProfile && (
        <EditProfileModal
          apiUrl={apiUrl}
          token={token}
          profile={profile}
          onSaved={(updated) => {
            onProfileUpdated(updated);
            setShowEditProfile(false);
            showToast('Profile guardrails updated', 'success');
          }}
          onClose={() => setShowEditProfile(false)}
        />
      )}
    </div>
  );
}
