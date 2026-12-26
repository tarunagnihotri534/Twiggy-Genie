'use client';

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ShoppingBag,
  Clock,
  Trash2,
  Plus,
  Minus,
  AlertTriangle,
  Package,
  Check,
  Wand2,
  Tag,
  X,
  Flame,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import { SpotlightCard } from './ui/SpotlightCard';
import { ShinyBadge } from './ui/ShinyBadge';
import { DishIcon } from './ui/DishIcon';

export interface CartItemData {
  dish_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level?: number;
  allergens?: string[];
  price: number;
  quantity: number;
  lineTotal: number;
}

export interface CartData {
  id?: string;
  version?: number;
  restaurant_id: string | null;
  restaurant: { id: string; name: string; city: string; cuisine?: string; is_open: boolean } | null;
  items: CartItemData[];
  itemCount?: number;
  subtotalAmount?: number;
  couponCode?: string | null;
  discountAmount?: number;
  fees?: number;
  totalAmount: number;
  estimatedEtaMinutes: number;
  budgetStatus?: {
    limit: number | null;
    total: number;
    remaining: number | null;
    exceeded: boolean;
    nearLimit: boolean;
    percentage: number | null;
  };
  requiresHighValueConfirmation?: boolean;
  warnings?: string[];
}

export interface OrderData {
  id: string;
  restaurant_id: string;
  totalAmount: number;
  etaMinutes: number;
  status: string;
  placedAt: string;
  restaurant?: { name: string };
  items: Array<{ dish_id: string; name: string; quantity: number; price: number }>;
}

const ORDER_STEPS = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

const EMPTY_PROMPTS = [
  'Spicy veg under ₹300',
  'Light Jain lunch',
];

interface CartPanelProps {
  cart: CartData | null;
  cartLoading?: boolean;
  orders: OrderData[];
  activeBudget?: number | null;
  agentHighlightedIds?: string[];
  onUpdateQty: (dishId: string, quantity: number, item?: CartItemData) => void;
  onClearCart: () => void;
  onQuickConfirm: () => void;
  onFixBudget?: () => void;
  onCancelOrder: (orderId: string) => void;
  onPromptClick?: (prompt: string) => void;
  onBrowseRestaurants?: () => void;
  onOpenRestaurantMenu?: (restaurantId: string) => void;
  hasPendingPreview: boolean;
  onReviewOrder?: (couponCode?: string) => void;
  appliedCoupon?: { code: string; discountAmount: number; finalTotal: number } | null;
  applicableCoupons?: Array<{ code: string; estimatedDiscount: number; minOrder: number }>;
  onApplyCoupon?: (code: string) => Promise<{ ok: boolean; error?: string }>;
  onRemoveCoupon?: () => void;
}

export function CartPanel({
  cart,
  cartLoading = false,
  orders,
  activeBudget,
  agentHighlightedIds = [],
  onUpdateQty,
  onClearCart,
  onQuickConfirm,
  onFixBudget,
  onCancelOrder,
  onPromptClick,
  onBrowseRestaurants,
  onOpenRestaurantMenu,
  hasPendingPreview,
  onReviewOrder,
  appliedCoupon,
  applicableCoupons = [],
  onApplyCoupon,
  onRemoveCoupon,
}: CartPanelProps) {
  const prefersReducedMotion = useReducedMotion();
  const [couponOpen, setCouponOpen] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const holdTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const holdDelayRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopHold = () => {
    if (holdDelayRef.current) clearTimeout(holdDelayRef.current);
    if (holdTimerRef.current) clearInterval(holdTimerRef.current);
    holdDelayRef.current = null;
    holdTimerRef.current = null;
  };

  useEffect(() => () => stopHold(), []);

  const startHold = (fn: () => void) => {
    stopHold();
    holdDelayRef.current = setTimeout(() => {
      holdTimerRef.current = setInterval(fn, 130);
    }, 380);
  };

  const items = cart?.items ?? [];
  const itemCount = cart?.itemCount ?? items.reduce((s, i) => s + i.quantity, 0);
  const subtotal = cart?.subtotalAmount ?? items.reduce((s, i) => s + i.lineTotal, 0);
  const serverCouponCode = cart?.couponCode ?? appliedCoupon?.code ?? null;
  const discount = cart?.discountAmount ?? appliedCoupon?.discountAmount ?? 0;
  const fees = cart?.fees ?? 0;
  const total = cart?.couponCode !== undefined ? cart.totalAmount : Math.max(0, subtotal - discount + fees);
  const effectiveLimit = activeBudget ?? cart?.budgetStatus?.limit ?? null;
  const overBudget = Boolean(effectiveLimit && total > effectiveLimit);
  const nearLimit = Boolean(effectiveLimit && !overBudget && total >= effectiveLimit * 0.8);
  const budgetPct = effectiveLimit
    ? Math.min(100, Math.round((total / effectiveLimit) * 100))
    : 0;
  const restaurantClosed = Boolean(cart?.restaurant && !cart.restaurant.is_open);
  const footerDisabled = items.length === 0 || overBudget || restaurantClosed;
  const footerDisabledReason = restaurantClosed
    ? 'Restaurant is currently closed'
    : overBudget
      ? `Over budget by ₹${total - (effectiveLimit ?? 0)}`
      : null;

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto pr-1">
      <SpotlightCard className="shrink-0 rounded-xl p-4">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)]">
              <ShoppingBag className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold tracking-tight text-[var(--fg)]">
                  Live Cart
                </h2>
                {itemCount > 0 && <ShinyBadge>{itemCount}</ShinyBadge>}
              </div>
              {cart?.restaurant ? (
                onOpenRestaurantMenu ? (
                  <button
                    type="button"
                    onClick={() => onOpenRestaurantMenu(cart.restaurant!.id)}
                    className="inline-flex max-w-full items-center gap-1 truncate text-xs text-[var(--fg-muted)] underline-offset-2 hover:text-[var(--fg)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    title="Open restaurant menu"
                  >
                    <span className="truncate">{cart.restaurant.name}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </button>
                ) : (
                  <p className="truncate text-xs text-[var(--fg-muted)]">{cart.restaurant.name}</p>
                )
              ) : (
                <p className="text-xs text-[var(--fg-muted)]">No restaurant selected</p>
              )}
            </div>
          </div>

          {items.length > 0 && (
            confirmClear ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(false);
                    onClearCart();
                  }}
                  className="rounded-lg bg-red-500/20 px-2 py-1 text-xs font-semibold text-red-400 hover:bg-red-500/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                >
                  Clear?
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-lg border border-[var(--border)] px-2 py-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--fg-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            )
          )}
        </div>

        {/* Running Budget Bar */}
        {effectiveLimit && effectiveLimit > 0 && (
          <div className="mb-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-[var(--fg-muted)]">Budget</span>
              <span
                className={`font-mono font-semibold ${
                  overBudget
                    ? 'text-red-400'
                    : nearLimit
                      ? 'text-amber-400'
                      : 'text-[var(--fg)]'
                }`}
              >
                ₹{total} of ₹{effectiveLimit}
                {!overBudget && ` (₹${effectiveLimit - total} left)`}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
              <motion.div
                className={`h-full ${
                  overBudget
                    ? 'bg-red-500'
                    : nearLimit
                      ? 'bg-amber-400'
                      : 'bg-[var(--accent)]'
                }`}
                initial={false}
                animate={{ width: `${budgetPct}%` }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
              />
            </div>
            {overBudget && onFixBudget && (
              <div className="mt-2 flex items-center justify-between gap-2 text-xs text-red-400">
                <span>Over budget by ₹{total - effectiveLimit}</span>
                <button
                  type="button"
                  onClick={onFixBudget}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-400/40 bg-red-500/20 px-2 py-0.5 font-semibold text-red-200 hover:bg-red-500/30"
                >
                  <Wand2 className="h-3 w-3" />
                  Suggest swap
                </button>
              </div>
            )}
          </div>
        )}

        {cartLoading && !cart ? (
          <div className="space-y-2.5" aria-label="Loading cart">
            <div className="h-16 animate-pulse rounded-xl bg-[var(--bg)]" />
            <div className="h-16 animate-pulse rounded-xl bg-[var(--bg)]" />
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border)] px-3 py-6 text-center">
            <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg)] text-[var(--fg-muted)]">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-[var(--fg)]">Your cart is empty</p>
            <p className="mt-1 text-xs text-[var(--fg-muted)]">
              Ask Genie or browse restaurants to add dishes.
            </p>
            {onPromptClick && (
              <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                {EMPTY_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onPromptClick(p)}
                    className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-1 text-xs text-[var(--fg)] hover:border-[var(--border-strong)]"
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}
            {onBrowseRestaurants && (
              <button
                type="button"
                onClick={onBrowseRestaurants}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:opacity-90"
              >
                Browse restaurants
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            <AnimatePresence initial={false}>
              {items.map((item) => {
                const isGenieUpdated = agentHighlightedIds.includes(item.dish_id);
                const spice = item.spice_level ?? 0;
                return (
                  <motion.div
                    key={item.dish_id}
                    layout={!prefersReducedMotion}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === '+' || e.key === '=') {
                        e.preventDefault();
                        if (item.quantity < 20) onUpdateQty(item.dish_id, item.quantity + 1, item);
                      } else if (e.key === '-') {
                        e.preventDefault();
                        onUpdateQty(item.dish_id, item.quantity - 1, item);
                      }
                    }}
                    className={`rounded-xl border px-3 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                      isGenieUpdated
                        ? 'border-amber-500/40 bg-amber-500/10'
                        : 'border-[var(--border)] bg-[var(--bg)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <DishIcon name={item.name} size={32} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border ${
                                item.veg_type === 'veg'
                                  ? 'border-emerald-500'
                                  : 'border-red-500'
                              }`}
                              title={item.veg_type}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  item.veg_type === 'veg' ? 'bg-emerald-500' : 'bg-red-500'
                                }`}
                              />
                            </span>
                            <span className="truncate text-sm font-medium text-[var(--fg)]">
                              {item.name}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--fg-muted)]">
                            <span>₹{item.price} each</span>
                            {spice > 0 && (
                              <span className="inline-flex items-center text-orange-400" title={`Spice ${spice}/5`}>
                                {Array.from({ length: Math.min(3, spice) }).map((_, idx) => (
                                  <Flame key={idx} className="h-3 w-3" />
                                ))}
                              </span>
                            )}
                            {isGenieUpdated && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                                <Sparkles className="h-2.5 w-2.5" />
                                Updated by Genie
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.dish_id, 0, item)}
                        aria-label={`Remove ${item.name}`}
                        className="rounded p-1 text-[var(--fg-subtle)] hover:bg-[var(--surface-2)] hover:text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.dish_id, item.quantity - 1, item)}
                          onPointerDown={() =>
                            startHold(() => onUpdateQty(item.dish_id, Math.max(0, item.quantity - 1), item))
                          }
                          onPointerUp={stopHold}
                          onPointerLeave={stopHold}
                          className="rounded p-1 text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                          aria-label={`Decrease ${item.name} quantity`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[22px] text-center text-sm font-medium text-[var(--fg)]">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={item.quantity >= 20}
                          onClick={() =>
                            onUpdateQty(item.dish_id, Math.min(20, item.quantity + 1), item)
                          }
                          onPointerDown={() =>
                            startHold(() =>
                              onUpdateQty(item.dish_id, Math.min(20, item.quantity + 1), item),
                            )
                          }
                          onPointerUp={stopHold}
                          onPointerLeave={stopHold}
                          className="rounded p-1 text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)] disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                          aria-label={`Increase ${item.name} quantity`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="font-mono text-sm font-semibold text-[var(--fg)]">
                        ₹{item.lineTotal}
                      </span>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>

            {/* Collapsible Coupon Box */}
            {onApplyCoupon && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5 text-xs">
                {serverCouponCode && discount > 0 ? (
                  <div className="flex items-center justify-between gap-2 text-emerald-400">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Tag className="h-3.5 w-3.5" />
                      {serverCouponCode} applied (saved ₹{discount})
                    </span>
                    {onRemoveCoupon && (
                      <button
                        type="button"
                        onClick={() => {
                          onRemoveCoupon();
                          setCouponError(null);
                        }}
                        aria-label="Remove coupon"
                        className="rounded p-0.5 text-[var(--fg-muted)] hover:text-[var(--fg)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setCouponOpen((v) => !v)}
                      className="flex w-full items-center justify-between text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Tag className="h-3.5 w-3.5" />
                        Have a coupon?
                      </span>
                      <span>{couponOpen ? 'Hide' : 'Apply'}</span>
                    </button>

                    {couponOpen && (
                      <div className="mt-2 space-y-2">
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={couponInput}
                            onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                            placeholder="e.g. WELCOME50"
                            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--fg)] focus:border-[var(--border-strong)] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={applyingCoupon || !couponInput.trim()}
                            onClick={async () => {
                              setApplyingCoupon(true);
                              setCouponError(null);
                              const res = await onApplyCoupon(couponInput.trim());
                              if (!res.ok) setCouponError(res.error ?? 'Invalid coupon');
                              setApplyingCoupon(false);
                            }}
                            className="shrink-0 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] disabled:opacity-40"
                          >
                            {applyingCoupon ? '...' : 'Apply'}
                          </button>
                        </div>

                        {couponError && (
                          <p className="text-xs text-red-400">{couponError}</p>
                        )}

                        {applicableCoupons.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {applicableCoupons.map((c) => (
                              <button
                                key={c.code}
                                type="button"
                                onClick={async () => {
                                  setCouponInput(c.code);
                                  setApplyingCoupon(true);
                                  setCouponError(null);
                                  const res = await onApplyCoupon(c.code);
                                  if (!res.ok) setCouponError(res.error ?? 'Invalid coupon');
                                  setApplyingCoupon(false);
                                }}
                                className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 font-mono text-xs text-[var(--fg)] hover:border-[var(--border-strong)]"
                              >
                                {c.code} (-₹{c.estimatedDiscount})
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="sticky bottom-0 mt-3 space-y-2 border-t border-[var(--border)] bg-[var(--surface)] pt-3">
              <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  Estimated ETA
                </span>
                <span className="font-mono text-[var(--fg)]">
                  {cart?.estimatedEtaMinutes ?? 0} mins
                </span>
              </div>

              <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
                <span>Subtotal</span>
                <span className="font-mono">₹{subtotal}</span>
              </div>

              {discount > 0 && (
                <div className="flex items-center justify-between text-xs text-emerald-400">
                  <span>Discount ({serverCouponCode})</span>
                  <span className="font-mono">-₹{discount}</span>
                </div>
              )}

              {fees > 0 && (
                <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
                  <span>Fees</span>
                  <span className="font-mono">₹{fees}</span>
                </div>
              )}

              <div
                aria-live="polite"
                className="flex items-center justify-between text-sm font-semibold text-[var(--fg)]"
              >
                <span>Payable Total</span>
                <span className="font-mono">
                  {discount > 0 && (
                    <span className="mr-1.5 text-xs font-normal text-[var(--fg-muted)] line-through">
                      ₹{subtotal}
                    </span>
                  )}
                  ₹{total}
                </span>
              </div>

              {total > 2000 && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Total exceeds ₹2,000. Server requires extra explicit confirmation before placing.
                  </span>
                </div>
              )}

              {footerDisabledReason && (
                <p className="text-xs text-red-400">{footerDisabledReason}</p>
              )}

              {hasPendingPreview ? (
                <button
                  type="button"
                  disabled={footerDisabled}
                  onClick={onQuickConfirm}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Check className="h-4 w-4" />
                  Confirm Order (&ldquo;Yes&rdquo;)
                </button>
              ) : onReviewOrder ? (
                <button
                  type="button"
                  disabled={footerDisabled}
                  onClick={() => onReviewOrder(serverCouponCode ?? undefined)}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Review order (₹{total})
                </button>
              ) : null}
            </div>
          </div>
        )}
      </SpotlightCard>

      <SpotlightCard className="shrink-0 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-[var(--fg-muted)]" />
            <h2 className="text-sm font-semibold tracking-tight text-[var(--fg)]">
              Order Tracker
            </h2>
          </div>
          <ShinyBadge>{orders.length}</ShinyBadge>
        </div>

        {orders.length === 0 ? (
          <p className="text-xs text-[var(--fg-subtle)]">No active orders yet.</p>
        ) : (
          <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
            {orders.map((order) => {
              const stepIdx = ORDER_STEPS.indexOf(order.status);
              const isCancelled = order.status === 'CANCELLED';

              return (
                <div
                  key={order.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-[11px] text-[var(--fg-muted)]">
                      {order.restaurant?.name ?? order.restaurant_id}
                    </span>
                    <ShinyBadge variant={isCancelled ? 'default' : 'inverted'}>
                      {order.status.replace(/_/g, ' ')}
                    </ShinyBadge>
                  </div>

                  <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[var(--fg)]">
                    <div className="flex min-w-0 items-center gap-2">
                      <DishIcon name={order.items[0]?.name} size={24} />
                      <span className="truncate pr-2">
                        {order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono font-semibold">₹{order.totalAmount}</span>
                  </div>

                  {!isCancelled && (
                    <div className="mt-2.5 flex items-center gap-1">
                      {ORDER_STEPS.map((step, i) => (
                        <div
                          key={step}
                          className={`h-1 flex-1 rounded-full transition-colors ${
                            i <= stepIdx ? 'bg-emerald-400' : 'bg-[var(--border)]'
                          }`}
                          title={step}
                        />
                      ))}
                    </div>
                  )}

                  {!isCancelled &&
                    order.status !== 'DELIVERED' &&
                    order.status !== 'OUT_FOR_DELIVERY' && (
                      <button
                        type="button"
                        onClick={() => onCancelOrder(order.id)}
                        className="mt-2 text-[11px] text-[var(--fg-muted)] underline underline-offset-4 hover:text-[var(--fg)]"
                      >
                        Cancel order
                      </button>
                    )}
                </div>
              );
            })}
          </div>
        )}
      </SpotlightCard>
    </div>
  );
}
