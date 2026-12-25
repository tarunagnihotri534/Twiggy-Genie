'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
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
} from 'lucide-react';
import { SpotlightCard } from './ui/SpotlightCard';
import { ShinyBadge } from './ui/ShinyBadge';
import { DishIcon } from './ui/DishIcon';

export interface CartItemData {
  dish_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  price: number;
  quantity: number;
  lineTotal: number;
}

export interface CartData {
  restaurant_id: string | null;
  restaurant: { id: string; name: string; city: string; is_open: boolean } | null;
  items: CartItemData[];
  totalAmount: number;
  estimatedEtaMinutes: number;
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
  orders: OrderData[];
  activeBudget?: number | null;
  onUpdateQty: (dishId: string, quantity: number, item?: CartItemData) => void;
  onClearCart: () => void;
  onQuickConfirm: () => void;
  onFixBudget?: () => void;
  onCancelOrder: (orderId: string) => void;
  onPromptClick?: (prompt: string) => void;
  hasPendingPreview: boolean;
  onReviewOrder?: (couponCode?: string) => void;
  appliedCoupon?: { code: string; discountAmount: number; finalTotal: number } | null;
  applicableCoupons?: Array<{ code: string; estimatedDiscount: number; minOrder: number }>;
  onApplyCoupon?: (code: string) => Promise<{ ok: boolean; error?: string }>;
  onRemoveCoupon?: () => void;
}

export function CartPanel({
  cart,
  orders,
  activeBudget,
  onUpdateQty,
  onClearCart,
  onQuickConfirm,
  onFixBudget,
  onCancelOrder,
  onPromptClick,
  hasPendingPreview,
  onReviewOrder,
  appliedCoupon,
  applicableCoupons = [],
  onApplyCoupon,
  onRemoveCoupon,
}: CartPanelProps) {
  const [couponOpen, setCouponOpen] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  const items = cart?.items ?? [];
  const subtotal = cart?.totalAmount ?? 0;
  const discount = appliedCoupon?.discountAmount ?? 0;
  const total = Math.max(0, subtotal - discount);
  const overBudget = Boolean(activeBudget && total > activeBudget);
  const budgetPct = activeBudget
    ? Math.min(100, Math.round((total / activeBudget) * 100))
    : 0;

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto pr-0.5">
      <SpotlightCard className="p-4">
        <div className="mb-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-fg)]">
              <ShoppingBag className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold tracking-tight text-[var(--fg)]">
                Live Cart
              </h2>
              <p className="text-[11px] text-[var(--fg-muted)]">
                {cart?.restaurant ? cart.restaurant.name : 'No restaurant selected'}
              </p>
            </div>
          </div>

          {items.length > 0 && (
            <button
              type="button"
              onClick={onClearCart}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-[11px] text-[var(--fg-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
            >
              <Trash2 className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>

        {/* Running Budget Bar */}
        {activeBudget && activeBudget > 0 && (
          <div className="mb-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="text-[var(--fg-muted)]">Session budget</span>
              <span
                className={`font-mono font-semibold ${
                  overBudget ? 'text-red-400' : 'text-[var(--fg)]'
                }`}
              >
                ₹{total} of ₹{activeBudget}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
              <motion.div
                className={`h-full ${
                  overBudget ? 'bg-red-500' : 'bg-[var(--accent)]'
                }`}
                initial={false}
                animate={{ width: `${budgetPct}%` }}
                transition={{ duration: 0.2 }}
              />
            </div>
            {overBudget && onFixBudget && (
              <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-red-300">
                <span>Over budget by ₹{total - activeBudget}</span>
                <button
                  type="button"
                  onClick={onFixBudget}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-400/40 bg-red-500/20 px-2 py-0.5 font-semibold text-red-200 hover:bg-red-500/30"
                >
                  <Wand2 className="h-2.5 w-2.5" />
                  Fix budget
                </button>
              </div>
            )}
          </div>
        )}

        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border)] px-3 py-7 text-center">
            <p className="text-xs text-[var(--fg-muted)]">Your cart is empty.</p>
            <p className="mt-1 text-[11px] text-[var(--fg-subtle)]">
              Try asking Genie:
            </p>
            {onPromptClick && (
              <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
                {EMPTY_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onPromptClick(p)}
                    className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[10px] text-[var(--fg)] hover:border-[var(--border-strong)]"
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            <AnimatePresence initial={false}>
              {items.map((item) => (
                <motion.div
                  key={item.dish_id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5 pr-2">
                    <DishIcon name={item.name} size={32} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            item.veg_type === 'veg'
                              ? 'bg-emerald-400'
                              : 'border border-[var(--fg-muted)] bg-transparent'
                          }`}
                          title={item.veg_type}
                        />
                        <span className="truncate text-xs font-medium text-[var(--fg)]">
                          {item.name}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--fg-muted)]">
                        ₹{item.price} × {item.quantity} = ₹{item.lineTotal}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.dish_id, item.quantity - 1, item)}
                      className="rounded p-1 text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <motion.span
                      key={item.quantity}
                      initial={{ scale: 1.25 }}
                      animate={{ scale: 1 }}
                      className="min-w-[18px] text-center text-xs font-medium text-[var(--fg)]"
                    >
                      {item.quantity}
                    </motion.span>
                    <button
                      type="button"
                      disabled={item.quantity >= 20}
                      onClick={() => onUpdateQty(item.dish_id, Math.min(20, item.quantity + 1), item)}
                      className="rounded p-1 text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)] disabled:opacity-30"
                      aria-label="Increase quantity"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {/* Collapsible Coupon Box */}
            {onApplyCoupon && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5 text-xs">
                {appliedCoupon ? (
                  <div className="flex items-center justify-between gap-2 text-emerald-400">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Tag className="h-3.5 w-3.5" />
                      {appliedCoupon.code} applied (saved ₹{appliedCoupon.discountAmount})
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
                      className="flex w-full items-center justify-between text-[11px] font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Tag className="h-3 w-3" />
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
                            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--fg)] focus:border-[var(--border-strong)] focus:outline-none"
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
                            className="shrink-0 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-[11px] font-semibold text-[var(--accent-fg)] disabled:opacity-40"
                          >
                            {applyingCoupon ? '...' : 'Apply'}
                          </button>
                        </div>

                        {couponError && (
                          <p className="text-[11px] text-red-400">{couponError}</p>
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
                                className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--fg)] hover:border-[var(--border-strong)]"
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

              {discount > 0 && (
                <div className="flex items-center justify-between text-xs text-emerald-400">
                  <span>Discount ({appliedCoupon?.code})</span>
                  <span className="font-mono">-₹{discount}</span>
                </div>
              )}

              <div className="flex items-center justify-between text-sm font-semibold text-[var(--fg)]">
                <span>Total</span>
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
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Total exceeds ₹2,000. Server requires extra explicit confirmation before placing.
                  </span>
                </div>
              )}

              {hasPendingPreview ? (
                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  type="button"
                  onClick={onQuickConfirm}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90"
                >
                  <Check className="h-3.5 w-3.5" />
                  Confirm Order (&ldquo;Yes&rdquo;)
                </motion.button>
              ) : onReviewOrder ? (
                <button
                  type="button"
                  onClick={() => onReviewOrder(appliedCoupon?.code)}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90"
                >
                  Review order (₹{total})
                </button>
              ) : null}
            </div>
          </div>
        )}
      </SpotlightCard>

      <SpotlightCard className="p-4">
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
          <div className="space-y-3">
            {orders.slice(0, 3).map((order) => {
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
