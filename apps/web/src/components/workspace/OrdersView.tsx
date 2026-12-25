'use client';

import React, { useState } from 'react';
import { RotateCcw, XCircle, Clock, ChevronRight, X } from 'lucide-react';
import { DishIcon } from '@/components/ui/DishIcon';
import { OrderData } from '@/components/CartPanel';

const ORDER_STEPS = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

interface OrdersViewProps {
  orders: OrderData[];
  address: string;
  city: string;
  onCancelOrder: (orderId: string) => void;
  onReorder: (orderId: string) => void;
  onPromptClick: (prompt: string) => void;
}

export function OrdersView({
  orders,
  address,
  city,
  onCancelOrder,
  onReorder,
  onPromptClick,
}: OrdersViewProps) {
  const [tab, setTab] = useState<'active' | 'past'>('active');
  const [selectedOrder, setSelectedOrder] = useState<OrderData | null>(null);

  const activeOrders = orders.filter(
    (o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED',
  );
  const pastOrders = orders.filter(
    (o) => o.status === 'DELIVERED' || o.status === 'CANCELLED',
  );
  const visible = tab === 'active' ? activeOrders : pastOrders;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-[var(--fg)]">Your Orders</h2>
        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 text-xs">
          <button
            type="button"
            onClick={() => setTab('active')}
            className={`rounded-lg px-3 py-1 font-medium transition ${
              tab === 'active'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
            }`}
          >
            Active ({activeOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('past')}
            className={`rounded-lg px-3 py-1 font-medium transition ${
              tab === 'past'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
            }`}
          >
            Past ({pastOrders.length})
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm font-medium text-[var(--fg)]">
            No {tab} orders yet.
          </p>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">
            Try asking Genie to start an order:
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {['Spicy veg under ₹300', 'Biryani for dinner', 'Suggest something'].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onPromptClick(p)}
                className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs text-[var(--fg)] hover:border-[var(--border-strong)]"
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((order) => {
            const stepIdx = ORDER_STEPS.indexOf(order.status);
            const isCancelled = order.status === 'CANCELLED';
            const canCancel =
              !isCancelled &&
              order.status !== 'DELIVERED' &&
              order.status !== 'OUT_FOR_DELIVERY';

            return (
              <div
                key={order.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(order)}
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                  >
                    <DishIcon name={order.items[0]?.name} size={32} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 font-semibold text-[var(--fg)]">
                        <span className="truncate">
                          {order.restaurant?.name ?? order.restaurant_id}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 text-[var(--fg-muted)]" />
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--fg-muted)]">
                        {new Date(order.placedAt).toLocaleString()} · {order.items.length} item(s)
                        {(order as any).discountAmount > 0 && (
                          <span className="ml-1.5 text-emerald-400">
                            · Saved ₹{(order as any).discountAmount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="font-mono text-sm font-bold text-[var(--fg)]">
                      ₹{order.totalAmount}
                    </span>
                    <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-fg)]">
                      {order.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>

                {!isCancelled && (
                  <div className="mt-3 grid grid-cols-5 gap-1">
                    {ORDER_STEPS.map((s, idx) => (
                      <div key={s} className="space-y-1">
                        <div
                          className={`h-1.5 rounded-full ${
                            idx <= stepIdx ? 'bg-emerald-400' : 'bg-[var(--border)]'
                          }`}
                        />
                        <div className="truncate text-[9px] text-[var(--fg-muted)]">
                          {s.replace(/_/g, ' ')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex items-center justify-end gap-2 border-t border-[var(--border)] pt-2.5">
                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => onCancelOrder(order.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[11px] text-[var(--fg-muted)] hover:border-red-500/40 hover:text-red-400"
                    >
                      <XCircle className="h-3 w-3" />
                      Cancel
                    </button>
                  )}
                  {tab === 'past' && (
                    <button
                      type="button"
                      onClick={() => onReorder(order.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-fg)] hover:opacity-90"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reorder
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Order Details Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-5 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div>
                <div className="text-sm font-bold text-[var(--fg)]">
                  {selectedOrder.restaurant?.name ?? selectedOrder.restaurant_id}
                </div>
                <div className="font-mono text-[10px] text-[var(--fg-muted)]">
                  Order #{selectedOrder.id}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close order details"
                onClick={() => setSelectedOrder(null)}
                className="rounded-lg p-1 text-[var(--fg-muted)] hover:text-[var(--fg)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2">
              {selectedOrder.items.map((item) => (
                <div key={item.dish_id} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <DishIcon name={item.name} size={24} />
                    <span className="text-[var(--fg)]">
                      {item.quantity}× {item.name}
                    </span>
                  </div>
                  <span className="font-mono text-[var(--fg)]">
                    ₹{item.price * item.quantity}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-3 space-y-1 border-t border-[var(--border)] pt-3">
              {(selectedOrder as any).couponCode && (
                <div className="flex justify-between text-emerald-400">
                  <span>Coupon ({(selectedOrder as any).couponCode})</span>
                  <span>-₹{(selectedOrder as any).discountAmount ?? 0}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-[var(--fg)]">
                <span>Total Paid</span>
                <span className="font-mono">₹{selectedOrder.totalAmount}</span>
              </div>
            </div>

            <div className="mt-3 space-y-1 border-t border-[var(--border)] pt-3 text-[11px] text-[var(--fg-muted)]">
              <div>
                <strong>Delivery Address:</strong> {address || city}
              </div>
              <div className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />
                <span>Placed: {new Date(selectedOrder.placedAt).toLocaleString()}</span>
              </div>
              <div>
                <strong>Status:</strong> {selectedOrder.status.replace(/_/g, ' ')} (ETA {selectedOrder.etaMinutes}m)
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
