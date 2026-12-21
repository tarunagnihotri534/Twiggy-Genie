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
    <div className="flex h-full flex-col gap-4 overflow-y-auto pr-1">
      <SpotlightCard className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2a2a2a] bg-white text-black">
              <ShoppingBag className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold tracking-tight text-white">
                Live Cart
              </h2>
              <p className="text-[11px] text-zinc-400">
                {cart?.restaurant ? cart.restaurant.name : 'No restaurant selected'}
              </p>
            </div>
          </div>

          {items.length > 0 && (
            <button
              type="button"
              onClick={onClearCart}
              className="inline-flex items-center gap-1 rounded-lg border border-[#262626] px-2.5 py-1 text-[11px] text-zinc-400 transition-colors hover:border-white/40 hover:text-white"
            >
              <Trash2 className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>

        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#242424] py-10 text-center">
            <p className="text-xs text-zinc-500">Your cart is empty.</p>
            <p className="mt-1 text-[11px] text-zinc-600">
              Ask Genie to search & add dishes.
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
                  className="flex items-center justify-between rounded-xl border border-[#1f1f1f] bg-[#111111] px-3 py-2.5"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          item.veg_type === 'veg' ? 'bg-white' : 'border border-zinc-400 bg-transparent'
                        }`}
                        title={item.veg_type}
                      />
                      <span className="truncate text-xs font-medium text-white">
                        {item.name}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-400">
                      ₹{item.price} × {item.quantity} = ₹{item.lineTotal}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 rounded-lg border border-[#2a2a2a] bg-black p-0.5">
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                      className="rounded p-1 text-zinc-400 hover:bg-[#1a1a1a] hover:text-white"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="min-w-[18px] text-center text-xs font-medium text-white">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                      className="rounded p-1 text-zinc-400 hover:bg-[#1a1a1a] hover:text-white"
                      aria-label="Increase quantity"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            <div className="mt-4 space-y-2 border-t border-[#1e1e1e] pt-3">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  Estimated ETA
                </span>
                <span className="font-mono text-white">
                  {cart?.estimatedEtaMinutes ?? 0} mins
                </span>
              </div>

              <div className="flex items-center justify-between text-sm font-semibold text-white">
                <span>Total</span>
                <span className="font-mono">₹{total}</span>
              </div>

              {total > 2000 && (
                <div className="flex items-start gap-2 rounded-xl border border-white/25 bg-white/5 p-2.5 text-[11px] text-zinc-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white" />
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
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-black transition hover:bg-zinc-200"
                >
                  <Check className="h-3.5 w-3.5" />
                  Reply &ldquo;Yes&rdquo; to Confirm Order
                </motion.button>
              )}
            </div>
          </div>
        )}
      </SpotlightCard>

      <SpotlightCard className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-zinc-300" />
            <h2 className="text-sm font-semibold tracking-tight text-white">
              Orders
            </h2>
          </div>
          <ShinyBadge>{orders.length}</ShinyBadge>
        </div>

        {orders.length === 0 ? (
          <p className="text-xs text-zinc-500">No active orders yet.</p>
        ) : (
          <div className="space-y-3">
            {orders.slice(0, 4).map((order) => {
              const stepIdx = ORDER_STEPS.indexOf(order.status);
              const isCancelled = order.status === 'CANCELLED';

              return (
                <div
                  key={order.id}
                  className="rounded-xl border border-[#1f1f1f] bg-[#101010] p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-zinc-400">
                      {order.restaurant?.name ?? order.restaurant_id}
                    </span>
                    <ShinyBadge variant={isCancelled ? 'default' : 'inverted'}>
                      {order.status.replace(/_/g, ' ')}
                    </ShinyBadge>
                  </div>

                  <div className="mt-1.5 flex items-center justify-between text-xs text-white">
                    <span>
                      {order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                    </span>
                    <span className="font-mono font-semibold">₹{order.totalAmount}</span>
                  </div>

                  {!isCancelled && (
                    <div className="mt-3 flex items-center gap-1">
                      {ORDER_STEPS.map((step, i) => (
                        <div
                          key={step}
                          className={`h-1 flex-1 rounded-full transition-colors ${
                            i <= stepIdx ? 'bg-white' : 'bg-[#262626]'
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
                        className="mt-2.5 text-[11px] text-zinc-400 underline underline-offset-4 hover:text-white"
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
