'use client';

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { DishIcon } from '@/components/ui/DishIcon';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowUp,
  ArrowDown,
  Sparkles,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Square,
  Menu,
  ShoppingBag,
  X,
  SlidersHorizontal,
  RefreshCw,
  CloudRain,
  Sun,
  Cloud,
  Clock,
  Plus,
  Minus,
  RotateCcw,
} from 'lucide-react';
import { BlurText } from '@/components/ui/BlurText';
import { MarkdownText } from '@/components/ui/MarkdownText';
import { CartPanel, CartData, CartItemData, OrderData } from '@/components/CartPanel';
import { UserProfile } from '@/components/auth/AuthPanel';
import { LeftSidebar } from './LeftSidebar';
import { ToolTraceGroup, ToolTraceStep } from './ToolTraceGroup';
import {
  DishSuggestionGrid,
  OrderPreviewCard,
  OrderPlacedCard,
  HiddenSummaryChip,
  HiddenSummaryData,
} from './RichChatCards';
import { BrowseRestaurantsView } from './BrowseRestaurantsView';
import { OrdersView } from './OrdersView';
import { useToast } from '@/components/ui/ToastProvider';

const EditProfileModal = dynamic(
  () => import('./EditProfileModal').then((m) => m.EditProfileModal),
  { ssr: false },
);

const MessageMarkdown = memo(function MessageMarkdown({ content }: { content: string }) {
  return <MarkdownText content={content} />;
});

const STARTER_CHIPS = [
  'Spicy under ₹300',
  'Something Jain for 2',
  'Track my order',
  'Light veg lunch',
];

const QUICK_FILTER_CHIPS = [
  { id: 'veg', label: 'Veg', clause: 'veg' },
  { id: 'under300', label: 'Under ₹300', clause: 'under ₹300', budget: 300 },
  { id: 'fast', label: 'Under 30 min', clause: 'arriving in under 30 minutes' },
  { id: 'spicy', label: 'Spicy', clause: 'spicy' },
  { id: 'jain', label: 'Jain', clause: 'Jain friendly' },
] as const;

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
  const cartRef = useRef<CartData | null>(null);
  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);
  const [cartLoading, setCartLoading] = useState(true);
  const [agentHighlightedIds, setAgentHighlightedIds] = useState<string[]>([]);
  const [pendingSwitchPrompt, setPendingSwitchPrompt] = useState<{
    dishId: string;
    dishName: string;
    quantity: number;
    currentRestaurant: string;
    newRestaurant: string;
  } | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [voiceOutput, setVoiceOutput] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [input, setInput] = useState('');
  const [selectedFilters, setSelectedFilters] = useState<string[]>([]);
  const [sessionBudget, setSessionBudget] = useState<number | null>(
    profile.defaultBudget ?? null,
  );
  const [wakingServer, setWakingServer] = useState(false);
  const [userScrolledUp, setUserScrolledUp] = useState(false);
  const [suggestionsData, setSuggestionsData] = useState<{
    context: {
      city: string;
      timeSlot: string;
      timeLabel: string;
      weather: {
        temperatureC: number;
        condition: string;
        label: string;
      } | null;
      weatherFallback: boolean;
      summaryChip: string;
    };
    suggestions: Array<{
      dish_id: string;
      name: string;
      restaurant_id: string;
      restaurant_name: string;
      veg_type: string;
      price: number;
      estimated_eta_minutes: number;
      reason: string;
    }>;
  } | null>(null);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [usualOrders, setUsualOrders] = useState<
    Array<{
      order_id: string;
      restaurant_id: string;
      restaurant_name: string;
      items: Array<{ dish_id: string; name: string; price: number; quantity: number }>;
      totalAmount: number;
      lastOrderedAt: string;
      timesOrdered: number;
    }>
  >([]);
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [liveStatusLines, setLiveStatusLines] = useState<string[]>([]);
  const lastSeenOrderStatusRef = useRef<Record<string, string>>({});
  const [activeView, setActiveView] = useState<'chat' | 'browse' | 'orders'>('chat');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
    finalTotal: number;
  } | null>(null);
  const [applicableCoupons, setApplicableCoupons] = useState<
    Array<{ code: string; estimatedDiscount: number; minOrder: number }>
  >([]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const completedToolCountRef = useRef<number>(0);

  useEffect(() => {
    setSessionBudget(profile.defaultBudget ?? null);
  }, [profile.defaultBudget]);

  // Check server /health to show "Waking the kitchen, one moment" banner on cold start with auto-retry
  useEffect(() => {
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const ping = () => {
      const slowTimer = setTimeout(() => {
        if (active) setWakingServer(true);
      }, 1000);

      fetch(`${apiUrl}/health`)
        .then((r) => {
          clearTimeout(slowTimer);
          if (!active) return;
          if (r.ok) {
            setWakingServer(false);
          } else {
            setWakingServer(true);
            retryTimer = setTimeout(ping, 3000);
          }
        })
        .catch(() => {
          clearTimeout(slowTimer);
          if (!active) return;
          setWakingServer(true);
          retryTimer = setTimeout(ping, 3000);
        });
    };

    ping();
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [apiUrl]);

  useEffect(() => {
    let active = true;
    setSuggestionsLoading(true);
    fetch(`${apiUrl}/api/suggestions`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.context && Array.isArray(data?.suggestions)) {
          setSuggestionsData(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setSuggestionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apiUrl, token, profile.city, profile.diet, profile.allergens, profile.defaultBudget]);

  useEffect(() => {
    let active = true;
    fetch(`${apiUrl}/api/usual-orders`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.usual_orders)) {
          setUsualOrders(data.usual_orders);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [apiUrl, token, orders.length]);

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
        cartRef.current = c.cart;
        setCart(c.cart);
        setWakingServer(false);
      }
      if (ordersRes.ok) {
        const o = await ordersRes.json();
        setOrders(o.orders ?? []);
      }
    } catch {
      // ignore transient errors
    } finally {
      setCartLoading(false);
    }
  }, [apiUrl, token]);

  const broadcastCartSync = useCallback(() => {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('twiggy_cart_sync');
        ch.postMessage({ ts: Date.now() });
        ch.close();
      }
      localStorage.setItem('twiggy_cart_sync_ts', String(Date.now()));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    refreshCommerceState();
    const id = setInterval(refreshCommerceState, 10_000);
    const onFocus = () => refreshCommerceState();
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'twiggy_cart_sync_ts') refreshCommerceState();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('storage', onStorage);
    let ch: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel('twiggy_cart_sync');
      ch.onmessage = () => refreshCommerceState();
    }
    return () => {
      clearInterval(id);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('storage', onStorage);
      ch?.close();
    };
  }, [refreshCommerceState]);

  // Live SSE tracking for the active order with automatic reconnect & 5s polling fallback
  const activeOrderId = orders.find(
    (o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED',
  )?.id;

  useEffect(() => {
    if (!activeOrderId) return;
    let closed = false;
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let fallbackPollTimer: ReturnType<typeof setInterval> | null = null;
    let attempts = 0;

    const STATUS_MESSAGES: Record<string, string> = {
      ACCEPTED: 'Your order has been accepted by the restaurant.',
      PREPARING: 'Your order is being prepared in the kitchen.',
      OUT_FOR_DELIVERY: 'Your order is out for delivery!',
      DELIVERED: 'Your order has been delivered. Enjoy your meal!',
      CANCELLED: 'Your order was cancelled.',
    };

    const handleStatusUpdate = (payload: {
      id: string;
      status: string;
      placedAt?: string;
      etaMinutes?: number;
      cancelled?: boolean;
    }) => {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === payload.id
            ? {
                ...o,
                status: payload.status,
                ...(payload.cancelled !== undefined ? { cancelled: payload.cancelled } : {}),
              }
            : o,
        ),
      );
      const prevStatus = lastSeenOrderStatusRef.current[payload.id];
      if (prevStatus && prevStatus !== payload.status && STATUS_MESSAGES[payload.status]) {
        const msg = STATUS_MESSAGES[payload.status];
        setLiveStatusLines((prev) => [...prev.slice(-4), msg]);
      }
      lastSeenOrderStatusRef.current[payload.id] = payload.status;
    };

    const startPollingFallback = () => {
      if (fallbackPollTimer || closed) return;
      fallbackPollTimer = setInterval(async () => {
        try {
          const res = await fetch(`${apiUrl}/api/orders/${activeOrderId}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.order) {
              handleStatusUpdate(data.order);
              if (data.order.status === 'DELIVERED' || data.order.status === 'CANCELLED') {
                if (fallbackPollTimer) clearInterval(fallbackPollTimer);
              }
            }
          }
        } catch {
          // ignore
        }
      }, 5000);
    };

    const connectSse = async () => {
      if (closed) return;
      try {
        const tokRes = await fetch(`${apiUrl}/api/orders/${activeOrderId}/stream-token`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!tokRes.ok) {
          startPollingFallback();
          return;
        }
        const { streamToken } = await tokRes.json();
        if (closed || !streamToken) return;

        es = new EventSource(
          `${apiUrl}/api/orders/${activeOrderId}/stream?stream_token=${encodeURIComponent(streamToken)}`,
        );

        es.addEventListener('status', (evt: MessageEvent) => {
          attempts = 0;
          try {
            const payload = JSON.parse(evt.data);
            handleStatusUpdate(payload);
            if (payload.status === 'DELIVERED' || payload.status === 'CANCELLED') {
              es?.close();
            }
          } catch {
            // ignore parse error
          }
        });

        es.onerror = () => {
          es?.close();
          if (closed) return;
          attempts += 1;
          if (attempts <= 3) {
            reconnectTimer = setTimeout(connectSse, attempts * 2000);
          } else {
            startPollingFallback();
          }
        };
      } catch {
        startPollingFallback();
      }
    };

    connectSse();

    return () => {
      closed = true;
      es?.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (fallbackPollTimer) clearInterval(fallbackPollTimer);
    };
  }, [activeOrderId, apiUrl, token]);

  // Escape key closes modals and drawers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowEditProfile(false);
        setMobileNavOpen(false);
        setMobileCartOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: '/api/chat',
        headers: { Authorization: `Bearer ${token}` },
        body: { token, cartSnapshot: cart },
      }),
    [token, cart],
  );

  const { messages, sendMessage, status, setMessages, regenerate } = useChat({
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
          const utter = new SpeechSynthesisUtterance(text);
          utter.onstart = () => setIsSpeaking(true);
          utter.onend = () => setIsSpeaking(false);
          utter.onerror = () => setIsSpeaking(false);
          window.speechSynthesis.speak(utter);
        }
      }
    },
  });

  const isLoading = status === 'submitted' || status === 'streaming';

  // Refresh live cart & orders from server after every completed tool call
  useEffect(() => {
    let completed = 0;
    const touchedDishIds: string[] = [];
    for (const m of messages) {
      const parts = (m as any).parts ?? [];
      for (const p of parts) {
        if (
          typeof p?.type === 'string' &&
          p.type.startsWith('tool-') &&
          p.state === 'output-available'
        ) {
          completed++;
          const tName = p.type.slice('tool-'.length);
          if (
            (tName === 'add_to_cart' || tName === 'update_cart_item' || tName === 'reorder_from_past') &&
            !p.output?.isError &&
            p.input?.dish_id
          ) {
            touchedDishIds.push(String(p.input.dish_id));
          }
        }
      }
    }
    if (completed > completedToolCountRef.current) {
      completedToolCountRef.current = completed;
      refreshCommerceState();
      broadcastCartSync();
      const latestDish = touchedDishIds[touchedDishIds.length - 1];
      if (latestDish) {
        setAgentHighlightedIds([latestDish]);
        setTimeout(() => setAgentHighlightedIds([]), 4000);
      }
    }
  }, [messages, refreshCommerceState, broadcastCartSync]);

  // Smart auto-scroll: only scroll when user is near the bottom
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || userScrolledUp) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, status, userScrolledUp]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setUserScrolledUp(distanceFromBottom > 90);
  };

  const jumpToLatest = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      setUserScrolledUp(false);
    }
  };

  const sendWithFilters = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading) return;

    // Extract budget if stated in message
    const budgetMatch = /(?:under|below|within|max)\s*(?:₹|rs\.?)?\s*(\d{2,5})/i.exec(trimmed);
    if (budgetMatch) {
      const val = Number(budgetMatch[1]);
      if (Number.isFinite(val) && val > 0) {
        setSessionBudget((prev) => (prev ? Math.min(prev, val) : val));
      }
    }

    let finalText = trimmed;
    if (selectedFilters.length > 0) {
      const activeChips = QUICK_FILTER_CHIPS.filter((c) =>
        selectedFilters.includes(c.id),
      );
      const clauses = activeChips.map((c) => c.clause).join(', ');
      finalText = `${trimmed} (${clauses})`;
      const chipBudget = activeChips.find((c) => 'budget' in c)?.budget;
      if (chipBudget) {
        setSessionBudget((prev) =>
          prev ? Math.min(prev, chipBudget) : chipBudget,
        );
      }
      setSelectedFilters([]);
    }

    setUserScrolledUp(false);
    sendMessage({ text: finalText });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    sendWithFilters(input);
    setInput('');
  };

  const handleAddDishDirect = async (
    dishId: string,
    dishName: string,
    quantity: number = 1,
  ) => {
    const prevCart = cart;
    // Optimistic update if dish already exists in cart
    if (cart) {
      const existing = cart.items.find((i) => i.dish_id === dishId);
      if (existing) {
        const updatedItems = cart.items.map((i) =>
          i.dish_id === dishId
            ? {
                ...i,
                quantity: Math.min(20, i.quantity + quantity),
                lineTotal: i.price * Math.min(20, i.quantity + quantity),
              }
            : i,
        );
        setCart({
          ...cart,
          items: updatedItems,
          totalAmount: updatedItems.reduce((s, i) => s + i.lineTotal, 0),
        });
      }
    }

    try {
      const res = await fetch(`${apiUrl}/api/cart/items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ dish_id: dishId, quantity, expected_version: cartRef.current?.version }),
      });
      const data = await res.json();
      if (res.ok) {
        cartRef.current = data.cart;
        setCart(data.cart);
        broadcastCartSync();
        showToast(`Added ${dishName} to cart`, 'success');
      } else if (res.status === 409 && data.code === 'different_restaurant_cart') {
        setCart(prevCart);
        setPendingSwitchPrompt({
          dishId,
          dishName,
          quantity,
          currentRestaurant: data.current_restaurant?.name ?? 'another restaurant',
          newRestaurant: data.new_restaurant?.name ?? 'this restaurant',
        });
      } else if (res.status === 409 && data.code === 'cart_conflict') {
        refreshCommerceState();
        showToast('Cart updated elsewhere — refreshed', 'info');
      } else {
        setCart(prevCart);
        showToast(data.error ?? 'Could not add dish', 'error');
      }
    } catch {
      setCart(prevCart);
      showToast('Network error adding dish', 'error');
    }
  };

  const handleClearAndAdd = async (
    dishId: string,
    dishName: string,
    quantity: number = 1,
  ) => {
    await fetch(`${apiUrl}/api/cart`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const res = await fetch(`${apiUrl}/api/cart/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ dish_id: dishId, quantity }),
    });
    const data = await res.json();
    if (res.ok) {
      setCart(data.cart);
      broadcastCartSync();
      showToast(`Started new cart with ${dishName}`, 'success');
    } else {
      showToast(data.error ?? 'Could not add dish', 'error');
    }
  };

  useEffect(() => {
    if (!cart || cart.items.length === 0) {
      setAppliedCoupon(null);
      setApplicableCoupons([]);
      return;
    }
    let active = true;
    fetch(`${apiUrl}/api/coupons/applicable`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && Array.isArray(d?.coupons)) {
          setApplicableCoupons(d.coupons);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [apiUrl, token, cart?.totalAmount, cart?.items.length]);

  const handleApplyCoupon = async (
    code: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch(`${apiUrl}/api/cart/coupon`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ coupon_code: code, expected_version: cartRef.current?.version }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409) refreshCommerceState();
        return { ok: false, error: data.error ?? 'Invalid coupon' };
      }
      if (data.cart) {
        cartRef.current = data.cart;
        setCart(data.cart);
        setAppliedCoupon(
          data.cart.couponCode
            ? {
                code: data.cart.couponCode,
                discountAmount: data.cart.discountAmount ?? 0,
                finalTotal: data.cart.totalAmount ?? 0,
              }
            : null,
        );
        broadcastCartSync();
        showToast(
          `Applied ${data.cart.couponCode}: saved ₹${data.cart.discountAmount ?? 0}`,
          'success',
        );
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error applying coupon' };
    }
  };

  const handleRemoveCoupon = async () => {
    try {
      const res = await fetch(`${apiUrl}/api/cart/coupon`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.cart) {
        setCart(data.cart);
        setAppliedCoupon(null);
        broadcastCartSync();
        showToast('Coupon removed', 'info');
      }
    } catch {
      showToast('Network error removing coupon', 'error');
    }
  };

  const handleReviewOrder = (couponCode?: string) => {
    setActiveView('chat');
    setMobileCartOpen(false);
    sendMessage({
      text: couponCode
        ? `Please preview my order with coupon ${couponCode}`
        : 'Please preview my order',
    });
  };

  const handleReorderUsual = async (orderId: string) => {
    setReorderingId(orderId);
    try {
      const res = await fetch(`${apiUrl}/api/orders/${orderId}/reorder`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'Could not reorder', 'error');
        return;
      }
      if (data.cart) setCart(data.cart);
      const skippedCount = Array.isArray(data.skipped) ? data.skipped.length : 0;
      const addedCount = Array.isArray(data.added) ? data.added.length : 0;

      if (skippedCount > 0) {
        const skipDetails = data.skipped
          .map((s: any) => `${s.name}: ${s.reason}`)
          .join('; ');
        showToast(`Skipped ${skippedCount} item(s): ${skipDetails}`, 'info');
      }

      if (addedCount > 0) {
        const skipNote =
          skippedCount > 0
            ? ` (Skipped: ${data.skipped.map((s: any) => `${s.name} — ${s.reason}`).join('; ')})`
            : '';
        sendMessage({ text: `Please preview my reordered cart${skipNote}` });
      } else if (skippedCount > 0) {
        sendMessage({
          text: `I tried to reorder my usual, but items were skipped: ${data.skipped
            .map((s: any) => `${s.name} (${s.reason})`)
            .join('; ')}. Suggest safe alternatives?`,
        });
      }
    } catch {
      showToast('Network error while reordering', 'error');
    } finally {
      setReorderingId(null);
    }
  };

  const handleUpdateQty = async (
    dishId: string,
    quantity: number,
    item?: CartItemData,
  ) => {
    const prevCart = cart;
    const targetQty = Math.max(0, quantity);

    // Instant optimistic update (<10ms)
    if (cart) {
      const nextItems =
        targetQty === 0
          ? cart.items.filter((i) => i.dish_id !== dishId)
          : cart.items.map((i) =>
              i.dish_id === dishId
                ? { ...i, quantity: targetQty, lineTotal: i.price * targetQty }
                : i,
            );
      setCart({
        ...cart,
        restaurant: nextItems.length === 0 ? null : cart.restaurant,
        restaurant_id: nextItems.length === 0 ? null : cart.restaurant_id,
        items: nextItems,
        totalAmount: nextItems.reduce((s, i) => s + i.lineTotal, 0),
      });
    }

    try {
      const res = await fetch(`${apiUrl}/api/cart/items/${dishId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ quantity: targetQty, expected_version: cartRef.current?.version }),
      });
      const data = await res.json();
      if (res.ok) {
        cartRef.current = data.cart;
        setCart(data.cart);
        broadcastCartSync();
        if (targetQty <= 0 && item) {
          const restoreQty = Math.max(1, item.quantity);
          showToast(`Removed ${item.name}`, 'info', {
            label: 'Undo',
            onClick: () => handleAddDishDirect(dishId, item.name, restoreQty),
          });
        }
      } else if (res.status === 409 && data.code === 'cart_conflict') {
        refreshCommerceState();
        showToast('Cart updated elsewhere — refreshed', 'info');
      } else {
        setCart(prevCart);
        showToast(data.error ?? 'Could not update cart quantity', 'error');
      }
    } catch {
      setCart(prevCart);
      showToast('Network error updating cart', 'error');
    }
  };

  const handleClearCart = async () => {
    const prevCart = cart;
    if (cart) {
      setCart({ ...cart, restaurant: null, restaurant_id: null, items: [], totalAmount: 0, estimatedEtaMinutes: 0 });
    }
    try {
      const res = await fetch(`${apiUrl}/api/cart`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setCart(data.cart);
        broadcastCartSync();
        showToast('Cart cleared', 'info');
      } else {
        setCart(prevCart);
        showToast('Could not clear cart', 'error');
      }
    } catch {
      setCart(prevCart);
      showToast('Network error clearing cart', 'error');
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

  const handleDirectConfirmPreview = async (
    confirmationId: string,
    highValueConfirmed: boolean,
  ) => {
    const res = await fetch(`${apiUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        confirmation_id: confirmationId,
        high_value_confirmed: highValueConfirmed,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      showToast('Order placed!', 'success');
      refreshCommerceState();
      sendMessage({
        text: `Order confirmed! Track order ${data.order.id}`,
      });
    } else {
      showToast(data.error ?? 'Could not place order', 'error');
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
      setLiveTranscript('');
      return;
    }

    const rec = new SpeechRecognition();
    rec.lang = 'en-IN';
    rec.interimResults = true;
    rec.onresult = (event: any) => {
      let interim = '';
      let finalStr = '';
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) finalStr += res[0].transcript;
        else interim += res[0].transcript;
      }
      setLiveTranscript(interim || finalStr);
      if (finalStr.trim()) {
        setListening(false);
        setLiveTranscript('');
        sendWithFilters(finalStr);
      }
    };
    rec.onerror = () => {
      setListening(false);
      setLiveTranscript('');
    };
    rec.onend = () => {
      setListening(false);
      setLiveTranscript('');
    };
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const stopSpeaking = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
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
          } else if (
            (toolName === 'place_order' && !p.output?.isError) ||
            toolName === 'add_to_cart'
          ) {
            pending = false;
          }
        }
      }
    }
    return pending;
  })();

  const cartCount = (cart?.items ?? []).reduce((s, i) => s + i.quantity, 0);
  const cartTotal = cart?.totalAmount ?? 0;

  const contextualChips = hasPendingPreview
    ? ['Yes, order', 'Make it two', 'Something less spicy', 'Swap restaurant']
    : orders.length > 0
      ? ['Track my order', 'Order something else']
      : ['Make it two', 'Something less spicy', 'Swap restaurant'];

  return (
    <div className="bg-clean-canvas flex h-screen flex-col overflow-hidden lg:flex-row">
      {/* Desktop Left Sidebar */}
      <div className="hidden w-64 shrink-0 lg:block">
        <LeftSidebar
          profile={profile}
          orders={orders}
          onEditProfile={() => setShowEditProfile(true)}
          onNewChat={() => {
            setMessages([]);
            setSessionBudget(profile.defaultBudget ?? null);
          }}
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

        <BrandLogo className="h-9 w-auto" />

        <button
          type="button"
          onClick={() => setShowEditProfile(true)}
          aria-label="Edit profile"
          className="rounded-lg border border-[var(--border)] p-2 text-[var(--fg)]"
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
      </header>

      {/* Main Chat Area */}
      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Waking Server Banner */}
        {wakingServer && (
          <div className="flex items-center justify-center gap-2 border-b border-[var(--border)] bg-amber-500/10 px-4 py-1.5 text-xs text-amber-200">
            <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
            Waking the kitchen, one moment...
          </div>
        )}

        {/* Top Context Bar (Desktop) */}
        <div className="hidden items-center justify-between border-b border-[var(--border)] bg-[var(--surface)]/70 px-6 py-2.5 text-xs lg:flex">
          <div className="flex items-center gap-3">
            <span className="text-[var(--fg-muted)]">
              Active guardrails:{' '}
              <span className="font-medium capitalize text-[var(--fg)]">
                {profile.diet}
              </span>
              {profile.allergens.length > 0 &&
                ` · No ${profile.allergens.join(', ')}`}
              {sessionBudget ? ` · Within ₹${sessionBudget}` : ''}
              {` · ${profile.city}`}
            </span>
            <button
              type="button"
              onClick={() => setShowEditProfile(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[11px] text-[var(--fg)] hover:border-[var(--border-strong)]"
            >
              <SlidersHorizontal className="h-3 w-3" />
              Edit
            </button>
          </div>

          <div className="flex items-center gap-2">
            {isSpeaking && (
              <button
                type="button"
                onClick={stopSpeaking}
                className="inline-flex items-center gap-1 rounded-lg border border-red-400/40 bg-red-500/15 px-2.5 py-1 text-[11px] font-medium text-red-200"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop Speaking
              </button>
            )}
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
        </div>

        {/* Top View Switcher */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)]/70 px-4 py-2">
          <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--bg)] p-0.5 text-xs">
            {(
              [
                { id: 'chat', label: 'Chat' },
                { id: 'browse', label: 'Browse Restaurants' },
                {
                  id: 'orders',
                  label: `Orders${orders.length > 0 ? ` (${orders.length})` : ''}`,
                },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveView(t.id)}
                className={`rounded-lg px-3 py-1 font-medium transition ${
                  activeView === t.id
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <span className="hidden text-[11px] text-[var(--fg-muted)] sm:inline">
            {profile.city} · {profile.diet}
          </span>
        </div>

        {/* Messages / Browse / Orders Area */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 space-y-4 overflow-y-auto px-4 pb-20 pt-6 sm:px-6 lg:pb-6"
        >
          {activeView === 'browse' ? (
            <BrowseRestaurantsView
              apiUrl={apiUrl}
              token={token}
              city={profile.city}
              cart={cart}
              onAddDish={handleAddDishDirect}
              onUpdateQty={(dishId, qty) => handleUpdateQty(dishId, qty)}
              onClearAndAdd={handleClearAndAdd}
            />
          ) : activeView === 'orders' ? (
            <OrdersView
              orders={orders}
              address={profile.city}
              city={profile.city}
              onCancelOrder={handleCancelOrder}
              onReorder={(id) => {
                setActiveView('chat');
                handleReorderUsual(id);
              }}
              onPromptClick={(p) => {
                setActiveView('chat');
                sendWithFilters(p);
              }}
            />
          ) : messages.length === 0 ? (
            <div className="mx-auto flex min-h-full max-w-xl flex-col items-center justify-center py-4 text-center">
              <div className="mb-4">
                <BrandLogo priority className="h-20 w-auto sm:h-24" />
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
                    onClick={() => sendWithFilters(chip)}
                    className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--fg)] transition hover:border-[var(--border-strong)]"
                  >
                    {chip}
                  </motion.button>
                ))}
              </div>

              {/* "Your usual" Returning-User Card */}
              {usualOrders.length > 0 && (
                <div className="mt-6 w-full max-w-2xl text-left">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--fg-muted)]">
                      Your usual
                    </span>
                    <span className="text-[11px] text-[var(--fg-subtle)]">
                      Ordered {usualOrders[0].timesOrdered}× before
                    </span>
                  </div>
                  <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="text-xs font-semibold text-[var(--fg)]">
                        {usualOrders[0].restaurant_name}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {usualOrders[0].items.map((item) => (
                          <div
                            key={item.dish_id}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[11px] text-[var(--fg)]"
                          >
                            <DishIcon name={item.name} size={24} />
                            <span>
                              {item.quantity}× {item.name}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="font-mono text-sm font-bold text-[var(--fg)]">
                        ₹{usualOrders[0].totalAmount}
                      </span>
                      <button
                        type="button"
                        disabled={reorderingId === usualOrders[0].order_id}
                        onClick={() => handleReorderUsual(usualOrders[0].order_id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {reorderingId === usualOrders[0].order_id ? 'Reordering...' : 'Reorder'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Weather & Time-of-day Suggestion Cards */}
              {suggestionsData && suggestionsData.suggestions.length > 0 ? (
                <div className="mt-7 w-full max-w-2xl text-left">
                  <div className="mb-2.5 flex items-center justify-between px-1">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--fg-muted)]">
                      Picked for right now
                    </span>
                    <span className="text-[11px] text-[var(--fg-subtle)]">
                      {suggestionsData.context.summaryChip}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {suggestionsData.suggestions.slice(0, 3).map((s) => (
                      <div
                        key={s.dish_id}
                        className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 transition hover:border-[var(--border-strong)]"
                      >
                        <div>
                          <div className="flex items-start gap-2.5">
                            <DishIcon name={s.name} size={40} />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-xs font-semibold text-[var(--fg)] line-clamp-1">
                                  {s.name}
                                </span>
                                <span
                                  className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                                    s.veg_type === 'veg' ? 'bg-emerald-500' : 'bg-amber-500'
                                  }`}
                                  title={s.veg_type}
                                />
                              </div>
                              <p className="mt-0.5 text-[11px] text-[var(--fg-muted)] line-clamp-1">
                                {s.restaurant_name} · {s.estimated_eta_minutes}m
                              </p>
                            </div>
                          </div>
                          <p className="mt-2 text-[11px] leading-snug text-[var(--fg-subtle)]">
                            {s.reason}
                          </p>
                        </div>
                        <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2.5">
                          <span className="text-xs font-semibold text-[var(--fg)]">
                            ₹{s.price}
                          </span>
                          {(() => {
                            const inCartQty = cart?.items.find((i) => i.dish_id === s.dish_id)?.quantity ?? 0;
                            if (inCartQty > 0) {
                              return (
                                <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateQty(s.dish_id, inCartQty - 1)}
                                    aria-label={`Decrease ${s.name} quantity`}
                                    className="rounded p-1 text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
                                  >
                                    <Minus className="h-3 w-3" />
                                  </button>
                                  <span className="min-w-[18px] text-center text-xs font-semibold text-[var(--fg)]">
                                    {inCartQty}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={inCartQty >= 20}
                                    onClick={() => handleUpdateQty(s.dish_id, Math.min(20, inCartQty + 1))}
                                    aria-label={`Increase ${s.name} quantity`}
                                    className="rounded p-1 text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)] disabled:opacity-30"
                                  >
                                    <Plus className="h-3 w-3" />
                                  </button>
                                </div>
                              );
                            }
                            return (
                              <button
                                type="button"
                                onClick={() => handleAddDishDirect(s.dish_id, s.name)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-fg)] transition hover:opacity-90"
                              >
                                <Plus className="h-3 w-3" />
                                Add
                              </button>
                            );
                          })()}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : suggestionsLoading ? (
                <div className="mt-7 grid w-full max-w-2xl grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-28 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
                    />
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-4">
              {messages.map((m, mIdx) => {
                const isUser = m.role === 'user';
                const parts = ((m as any).parts as any[]) ?? [];

                const toolSteps: ToolTraceStep[] = [];
                const textSegments: string[] = [];
                let menuResult: any = null;
                let searchHiddenSummary: HiddenSummaryData | null = null;
                let previewResult: any = null;
                let placedOrderResult: any = null;

                parts.forEach((part, idx) => {
                  if (part.type === 'text' && part.text) {
                    textSegments.push(part.text);
                  } else if (
                    typeof part.type === 'string' &&
                    part.type.startsWith('tool-')
                  ) {
                    const toolName = part.type.slice('tool-'.length);
                    const isDone =
                      part.state === 'output-available' ||
                      part.state === 'output-error';
                    const output =
                      part.output ??
                      (part.errorText
                        ? { isError: true, error: part.errorText }
                        : undefined);
                    toolSteps.push({
                      id: part.toolCallId ?? `${m.id}-${idx}`,
                      toolName,
                      state: isDone ? 'result' : 'call',
                      args: part.input,
                      result: output,
                    });

                    if (isDone && output && !output.isError) {
                      const data = output.structuredContent ?? output;
                      if (toolName === 'get_menu' && Array.isArray(data?.dishes)) {
                        menuResult = data;
                      } else if (
                        toolName === 'search_restaurants' &&
                        data?.hidden_summary
                      ) {
                        searchHiddenSummary = data.hidden_summary;
                      } else if (
                        toolName === 'preview_order' &&
                        data?.confirmation_id
                      ) {
                        previewResult = data;
                      } else if (toolName === 'place_order' && data?.order) {
                        placedOrderResult = data.order;
                      }
                    }
                  }
                });

                const combinedText = textSegments.join('\n').trim();
                const isLastAssistant =
                  !isUser && mIdx === messages.length - 1;
                const isEmptyOrTruncated =
                  !isUser &&
                  !(isLoading && isLastAssistant) &&
                  (combinedText === '' || /^[-*•\s]+$/.test(combinedText)) &&
                  !previewResult &&
                  !placedOrderResult;

                return (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`w-full max-w-[92%] space-y-1.5 sm:max-w-[85%] ${
                        isUser ? 'flex flex-col items-end' : ''
                      }`}
                    >
                      {/* Grouped Tool Trace Card */}
                      {!isUser && toolSteps.length > 0 && (
                        <ToolTraceGroup
                          steps={toolSteps}
                          onRefreshPreview={() =>
                            sendMessage({ text: 'Please refresh the order preview' })
                          }
                          onClearAndAdd={handleClearAndAdd}
                        />
                      )}

                      {/* Rich Dish Suggestion Cards */}
                      {!isUser && menuResult && (
                        <>
                          <DishSuggestionGrid
                            restaurantName={menuResult.restaurant?.name ?? 'Menu'}
                            dishes={menuResult.dishes}
                            cartItems={cart?.items ?? []}
                            onAddDish={handleAddDishDirect}
                            onUpdateQty={(dishId, qty) => handleUpdateQty(dishId, qty)}
                          />
                          <HiddenSummaryChip summary={menuResult.hidden_summary} />
                        </>
                      )}

                      {!isUser && !menuResult && searchHiddenSummary && (
                        <HiddenSummaryChip summary={searchHiddenSummary} />
                      )}

                      {/* Assistant or User Message Bubble */}
                      {combinedText && !/^[-*•\s]+$/.test(combinedText) && (
                        <div
                          className={`rounded-2xl px-4 py-2.5 text-sm ${
                            isUser
                              ? 'bg-[var(--accent)] font-medium text-[var(--accent-fg)]'
                              : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]'
                          }`}
                        >
                          {isUser ? (
                            <span className="whitespace-pre-wrap">{combinedText}</span>
                          ) : (
                            <MessageMarkdown content={combinedText} />
                          )}
                        </div>
                      )}

                      {/* Never-Empty / Truncated Reply Fallback */}
                      {isEmptyOrTruncated && (
                        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-xs text-[var(--fg-muted)]">
                          <span>Genie didn&apos;t finish that reply.</span>
                          <button
                            type="button"
                            onClick={() => regenerate()}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 font-medium text-[var(--fg)] hover:border-[var(--border-strong)]"
                          >
                            <RefreshCw className="h-3 w-3" />
                            Retry
                          </button>
                        </div>
                      )}

                      {/* Rich Order Preview Card */}
                      {!isUser && previewResult && isLastAssistant && (
                        <OrderPreviewCard
                          preview={previewResult}
                          profile={profile}
                          activeBudget={sessionBudget}
                          disabled={isLoading}
                          onConfirm={(hv) =>
                            handleDirectConfirmPreview(
                              previewResult.confirmation_id,
                              hv,
                            )
                          }
                          onEdit={() =>
                            sendMessage({
                              text: 'I want to edit my cart before ordering',
                            })
                          }
                        />
                      )}

                      {/* Rich Order Placed Card */}
                      {!isUser && placedOrderResult && (
                        <OrderPlacedCard
                          order={placedOrderResult}
                          liveOrder={orders.find(
                            (o) => o.id === placedOrderResult.id,
                          )}
                          onCancelOrder={handleCancelOrder}
                        />
                      )}

                      {/* Contextual Next-Action Chips */}
                      {isLastAssistant && !isLoading && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {contextualChips.map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => sendMessage({ text: chip })}
                              className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-1 text-[11px] text-[var(--fg-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                            >
                              {chip}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}

              {liveStatusLines.map((line, i) => (
                <div
                  key={`${line}-${i}`}
                  className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--fg-muted)]"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  <span>{line}</span>
                </div>
              ))}

              {isLoading && (
                <div className="flex items-center gap-2 text-xs text-[var(--fg-muted)]">
                  <span className="flex gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--fg)] [animation-delay:-0.3s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--fg)] [animation-delay:-0.15s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--fg)]" />
                  </span>
                  Genie is typing...
                </div>
              )}
            </div>
          )}
        </div>

        {/* Jump to Latest Button */}
        <AnimatePresence>
          {userScrolledUp && messages.length > 0 && (
            <motion.button
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              type="button"
              onClick={jumpToLatest}
              className="absolute bottom-28 right-6 z-20 inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] shadow-lg"
            >
              <ArrowDown className="h-3.5 w-3.5" />
              Jump to latest
            </motion.button>
          )}
        </AnimatePresence>

        {/* Mobile Floating Cart Button */}
        <div className="fixed bottom-24 right-4 z-20 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-fg)] shadow-xl"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>{cartCount > 0 ? `${cartCount} · ₹${cartTotal}` : 'Cart'}</span>
          </button>
        </div>

        {/* Quick Filters + Input Bar */}
        <div className="border-t border-[var(--border)] bg-[var(--surface)] px-3 pb-3 pt-2 sm:px-4">
          <div className="mx-auto max-w-3xl space-y-2">
            {/* Live Weather & Time Context Chip + Quick Filter Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              {suggestionsData?.context?.summaryChip && (
                <button
                  type="button"
                  onClick={() => sendWithFilters('Suggest something for right now')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--fg)] transition hover:border-[var(--accent)]"
                  title="Ask Genie for weather & time-of-day suggestions"
                >
                  {suggestionsData.context.weather?.condition === 'rainy' ? (
                    <CloudRain className="h-3 w-3 text-sky-400" />
                  ) : suggestionsData.context.weather?.condition === 'hot' ||
                    suggestionsData.context.weather?.condition === 'clear' ? (
                    <Sun className="h-3 w-3 text-amber-400" />
                  ) : suggestionsData.context.weather ? (
                    <Cloud className="h-3 w-3 text-zinc-400" />
                  ) : (
                    <Clock className="h-3 w-3 text-[var(--fg-muted)]" />
                  )}
                  <span>{suggestionsData.context.summaryChip}</span>
                </button>
              )}
              {QUICK_FILTER_CHIPS.map((chip) => {
                const active = selectedFilters.includes(chip.id);
                return (
                  <button
                    key={chip.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setSelectedFilters((prev) =>
                        prev.includes(chip.id)
                          ? prev.filter((x) => x !== chip.id)
                          : [...prev, chip.id],
                      )
                    }
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {listening && (
              <div className="flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] px-3 py-1.5 text-xs text-[var(--fg)]">
                <span className="h-2.5 w-2.5 animate-ping rounded-full bg-red-500" />
                <span>
                  {liveTranscript || 'Listening... speak your order'}
                </span>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="flex items-end gap-2 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-1.5 focus-within:border-[var(--accent)]"
            >
              <button
                type="button"
                onClick={toggleVoiceInput}
                aria-label={listening ? 'Stop voice input' : 'Start voice input'}
                className={`rounded-xl p-2 transition ${
                  listening
                    ? 'animate-pulse bg-red-500 text-white'
                    : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                }`}
              >
                {listening ? (
                  <MicOff className="h-4 w-4" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>

              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (input.trim() && !isLoading) {
                      sendWithFilters(input);
                      setInput('');
                    }
                  }
                }}
                disabled={isLoading}
                aria-label="Message Twiggy Genie"
                placeholder="Ask Genie for food, edits ('make it two'), or reply 'yes' to order..."
                className="max-h-28 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:outline-none"
              />

              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                aria-label="Send message"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] transition hover:opacity-90 disabled:opacity-40"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </main>

      {/* Desktop Right Cart Panel */}
      <div className="hidden h-full min-h-0 w-80 shrink-0 border-l border-[var(--border)] bg-[var(--surface)]/50 p-4 lg:flex lg:flex-col xl:w-96">
        <CartPanel
          cart={cart}
          cartLoading={cartLoading}
          orders={orders}
          activeBudget={sessionBudget}
          agentHighlightedIds={agentHighlightedIds}
          onUpdateQty={handleUpdateQty}
          onClearCart={handleClearCart}
          onQuickConfirm={() => sendMessage({ text: 'yes' })}
          onFixBudget={() =>
            sendMessage({
              text: `My cart is over my ₹${sessionBudget} budget. Please swap for cheaper options within ₹${sessionBudget}.`,
            })
          }
          onCancelOrder={handleCancelOrder}
          onPromptClick={(p) => sendWithFilters(p)}
          onBrowseRestaurants={() => setActiveView('browse')}
          onOpenRestaurantMenu={() => setActiveView('browse')}
          hasPendingPreview={hasPendingPreview}
          onReviewOrder={handleReviewOrder}
          appliedCoupon={appliedCoupon}
          applicableCoupons={applicableCoupons}
          onApplyCoupon={handleApplyCoupon}
          onRemoveCoupon={handleRemoveCoupon}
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
                  setSessionBudget(profile.defaultBudget ?? null);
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

      {/* Mobile Bottom Sheet Cart */}
      <AnimatePresence>
        {mobileCartOpen && (
          <div className="fixed inset-0 z-50 flex items-end lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileCartOpen(false)}
              className="fixed inset-0 bg-black/60"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.22 }}
              onTouchStart={(e) => {
                touchStartYRef.current = e.touches[0]?.clientY ?? null;
              }}
              onTouchEnd={(e) => {
                const startY = touchStartYRef.current;
                const endY = e.changedTouches[0]?.clientY ?? null;
                touchStartYRef.current = null;
                if (startY !== null && endY !== null && endY - startY > 70) {
                  setMobileCartOpen(false);
                }
              }}
              className="relative z-10 flex max-h-[82vh] w-full flex-col rounded-t-3xl border-t border-[var(--border-strong)] bg-[var(--surface)] p-4"
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)]" />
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
                  cartLoading={cartLoading}
                  orders={orders}
                  activeBudget={sessionBudget}
                  agentHighlightedIds={agentHighlightedIds}
                  onUpdateQty={handleUpdateQty}
                  onClearCart={handleClearCart}
                  onQuickConfirm={() => {
                    setMobileCartOpen(false);
                    sendMessage({ text: 'yes' });
                  }}
                  onFixBudget={() => {
                    setMobileCartOpen(false);
                    sendMessage({
                      text: `My cart is over my ₹${sessionBudget} budget. Please swap for cheaper options within ₹${sessionBudget}.`,
                    });
                  }}
                  onCancelOrder={handleCancelOrder}
                  onPromptClick={(p) => {
                    setMobileCartOpen(false);
                    sendWithFilters(p);
                  }}
                  onBrowseRestaurants={() => {
                    setMobileCartOpen(false);
                    setActiveView('browse');
                  }}
                  onOpenRestaurantMenu={() => {
                    setMobileCartOpen(false);
                    setActiveView('browse');
                  }}
                  hasPendingPreview={hasPendingPreview}
                  onReviewOrder={handleReviewOrder}
                  appliedCoupon={appliedCoupon}
                  applicableCoupons={applicableCoupons}
                  onApplyCoupon={handleApplyCoupon}
                  onRemoveCoupon={handleRemoveCoupon}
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

      {/* Different Restaurant Switch Prompt */}
      {pendingSwitchPrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Start new cart"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-5 shadow-xl">
            <h3 className="text-sm font-semibold text-[var(--fg)]">
              Replace current cart?
            </h3>
            <p className="mt-2 text-xs text-[var(--fg-muted)]">
              Your cart has items from{' '}
              <strong className="text-[var(--fg)]">
                {pendingSwitchPrompt.currentRestaurant}
              </strong>
              . Clear it and start a new cart with{' '}
              <strong className="text-[var(--fg)]">
                {pendingSwitchPrompt.newRestaurant}
              </strong>
              ?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingSwitchPrompt(null)}
                className="rounded-xl border border-[var(--border)] px-3.5 py-2 text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-2)]"
              >
                Keep current
              </button>
              <button
                type="button"
                onClick={async () => {
                  const p = pendingSwitchPrompt;
                  setPendingSwitchPrompt(null);
                  await handleClearAndAdd(p.dishId, p.dishName, p.quantity);
                }}
                className="rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:opacity-90"
              >
                Clear &amp; add
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
