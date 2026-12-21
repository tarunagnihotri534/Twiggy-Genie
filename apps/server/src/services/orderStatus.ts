import { OrderStatus } from '@twiggy/shared';

/**
 * Calculate order lifecycle status from elapsed time since placedAt.
 * Lifecycle: PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED
 */
export function calculateOrderStatus(
  placedAt: Date,
  etaMinutes: number,
  cancelled: boolean,
  now: Date = new Date(),
): OrderStatus {
  if (cancelled) {
    return 'CANCELLED';
  }

  const elapsedMinutes = Math.max(0, (now.getTime() - placedAt.getTime()) / 60_000);
  const effectiveEta = Math.max(5, etaMinutes);

  if (elapsedMinutes < 1) {
    return 'PLACED';
  }
  if (elapsedMinutes < 3) {
    return 'ACCEPTED';
  }
  if (elapsedMinutes < effectiveEta * 0.65) {
    return 'PREPARING';
  }
  if (elapsedMinutes < effectiveEta) {
    return 'OUT_FOR_DELIVERY';
  }
  return 'DELIVERED';
}
