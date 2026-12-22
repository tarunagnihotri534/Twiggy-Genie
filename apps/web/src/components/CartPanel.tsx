'use client';

import React from 'react';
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
} from 'lucide-react';
import { SpotlightCard } from './ui/SpotlightCard';
import { ShinyBadge } from './ui/ShinyBadge';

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

interface CartPanelProps {
  cart: CartData | null;
  orders: OrderData[];
  onUpdateQty: (dishId: string, quantity: number) => void;
  onClearCart: () => void;
  onQuickConfirm: () => void;
  onCancelOrder: (orderId: string) => void;
  hasPendingPreview: boolean;
}

export function CartPanel({
  cart,
  orders,
  onUpdateQty,
  onClearCart,
  onQuickConfirm,
  onCancelOrder,
  hasPendingPreview,
}: CartPanelProps) {
  const items = cart?.items ?? [];
  const total = cart?.totalAmount ?? 0;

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

        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border)] py-8 text-center">
            <p className="text-xs text-[var(--fg-muted)]">Your cart is empty.</p>
            <p className="mt-1 text-[11px] text-[var(--fg-subtle)]">
              Ask Genie to search &amp; add dishes.
            </p>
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
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          item.veg_type === 'veg'
                            ? 'bg-[var(--fg)]'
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

                  <div className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                      className="rounded p-1 text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="min-w-[18px] text-center text-xs font-medium text-[var(--fg)]">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                      className="rounded p-1 text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
                      aria-label="Increase quantity"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-3">
              <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  Estimated ETA
                </span>
                <span className="font-mono text-[var(--fg)]">
                  {cart?.estimatedEtaMinutes ?? 0} mins
                </span>
              </div>

              <div className="flex items-center justify-between text-sm font-semibold text-[var(--fg)]">
                <span>Total</span>
                <span className="font-mono">₹{total}</span>
              </div>

              {total > 2000 && (
                <div className="flex items-start gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] p-2.5 text-[11px] text-[var(--fg)]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Total exceeds ₹2,000. Server requires extra explicit confirmation before placing.
                  </span>
                </div>
              )}

              {hasPendingPreview && (
                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  type="button"
                  onClick={onQuickConfirm}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90"
                >
                  <Check className="h-3.5 w-3.5" />
                  Reply &ldquo;Yes&rdquo; to Confirm Order
                </motion.button>
              )}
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

                  <div className="mt-1.5 flex items-center justify-between text-xs text-[var(--fg)]">
                    <span className="truncate pr-2">
                      {order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                    </span>
                    <span className="shrink-0 font-mono font-semibold">₹{order.totalAmount}</span>
                  </div>

                  {!isCancelled && (
                    <div className="mt-2.5 flex items-center gap-1">
                      {ORDER_STEPS.map((step, i) => (
                        <div
                          key={step}
                          className={`h-1 flex-1 rounded-full transition-colors ${
                            i <= stepIdx ? 'bg-[var(--accent)]' : 'bg-[var(--border)]'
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
