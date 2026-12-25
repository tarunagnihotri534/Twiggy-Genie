import { Router, Response } from 'express';
import {
  SearchRestaurantsQuerySchema,
  GetMenuQuerySchema,
  AddToCartSchema,
  UpdateCartItemSchema,
} from '@twiggy/shared';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import {
  CommerceError,
  searchRestaurantsWithSummary,
  getRestaurantMenu,
  getCart,
  addToCart,
  updateCartItemQuantity,
  removeFromCart,
  clearCart,
  applyCouponToCart,
  removeCouponFromCart,
  previewOrder,
  placeOrder,
  listOrders,
  trackOrder,
  cancelOrder,
  getUsualOrders,
  reorderFromPast,
  validateAndComputeCoupon,
  listApplicableCoupons,
} from '../services/commerce';
import { getSuggestions } from '../services/suggestions';
import { signStreamToken, verifyStreamToken } from '../lib/jwt';
import { prisma } from '../lib/prisma';
import { calculateOrderStatus } from '../services/orderStatus';

export const commerceRouter = Router();

// SSE live tracking stream (authenticated via short-lived signed stream_token)
commerceRouter.get('/orders/:id/stream', async (req, res) => {
  const orderId = String(req.params.id);
  const rawToken = typeof req.query.stream_token === 'string' ? req.query.stream_token : '';

  if (!rawToken) {
    res.status(401).json({ error: 'Missing stream_token' });
    return;
  }

  let decoded: { userId: string; orderId: string };
  try {
    decoded = verifyStreamToken(rawToken);
  } catch {
    res.status(401).json({ error: 'Invalid or expired stream_token' });
    return;
  }

  if (decoded.orderId !== orderId) {
    res.status(403).json({ error: 'Stream token does not match this order' });
    return;
  }

  let initialOrder: Awaited<ReturnType<typeof trackOrder>>;
  try {
    initialOrder = await trackOrder(decoded.userId, orderId);
  } catch (err) {
    if (err instanceof CommerceError) {
      res.status(err.statusCode).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: 'Failed to load order' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let lastStatus = initialOrder.status;
  let closed = false;

  const sendStatus = (payload: Record<string, unknown>) => {
    if (closed) return;
    res.write(`event: status\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  sendStatus({
    id: initialOrder.id,
    status: initialOrder.status,
    placedAt: initialOrder.placedAt.toISOString(),
    etaMinutes: initialOrder.etaMinutes,
    cancelled: initialOrder.cancelled,
  });

  if (lastStatus === 'DELIVERED' || lastStatus === 'CANCELLED') {
    closed = true;
    res.end();
    return;
  }

  const pollInterval = setInterval(async () => {
    if (closed) return;
    try {
      const latest = await prisma.order.findFirst({
        where: { id: orderId, userId: decoded.userId },
        select: { id: true, placedAt: true, etaMinutes: true, cancelled: true },
      });
      if (!latest) {
        closed = true;
        clearInterval(pollInterval);
        clearInterval(heartbeatInterval);
        res.end();
        return;
      }
      const nextStatus = calculateOrderStatus(latest.placedAt, latest.etaMinutes, latest.cancelled);
      if (nextStatus !== lastStatus) {
        lastStatus = nextStatus;
        sendStatus({
          id: latest.id,
          status: nextStatus,
          placedAt: latest.placedAt.toISOString(),
          etaMinutes: latest.etaMinutes,
          cancelled: latest.cancelled,
        });
        if (nextStatus === 'DELIVERED' || nextStatus === 'CANCELLED') {
          closed = true;
          clearInterval(pollInterval);
          clearInterval(heartbeatInterval);
          res.end();
        }
      }
    } catch {
      // Keep stream alive across transient DB hiccups
    }
  }, 2000);

  const heartbeatInterval = setInterval(() => {
    if (!closed) {
      res.write(': heartbeat\n\n');
    }
  }, 15000);

  req.on('close', () => {
    closed = true;
    clearInterval(pollInterval);
    clearInterval(heartbeatInterval);
  });
});

commerceRouter.use(requireAuth);

function handleError(res: Response, err: unknown) {
  if (err instanceof CommerceError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details ?? {}),
    });
    return;
  }
  console.error('Commerce route error:', err);
  res.status(500).json({ error: 'Internal server error' });
}

commerceRouter.get('/suggestions', async (req: AuthenticatedRequest, res) => {
  try {
    const city = typeof req.query.city === 'string' ? req.query.city : undefined;
    const maxBudgetRaw =
      typeof req.query.max_budget === 'string' ? Number(req.query.max_budget) : undefined;
    const maxBudget =
      maxBudgetRaw !== undefined && Number.isFinite(maxBudgetRaw) && maxBudgetRaw > 0
        ? maxBudgetRaw
        : undefined;
    const result = await getSuggestions(req.userId!, { city, maxBudget });
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.get('/restaurants', async (req: AuthenticatedRequest, res) => {
  const parsed = SearchRestaurantsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid search query', details: parsed.error.flatten() });
    return;
  }
  try {
    const data = await searchRestaurantsWithSummary(req.userId!, parsed.data);
    res.json(data);
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.get('/restaurants/:id/menu', async (req: AuthenticatedRequest, res) => {
  const parsed = GetMenuQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid menu query', details: parsed.error.flatten() });
    return;
  }
  try {
    const menu = await getRestaurantMenu(req.userId!, String(req.params.id), parsed.data);
    res.json(menu);
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.get('/cart', async (req: AuthenticatedRequest, res) => {
  try {
    const cart = await getCart(req.userId!);
    res.json({ cart });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.post('/cart/items', async (req: AuthenticatedRequest, res) => {
  const parsed = AddToCartSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid cart item payload', details: parsed.error.flatten() });
    return;
  }
  const expectedVersion =
    typeof req.body?.expected_version === 'number' ? req.body.expected_version : undefined;
  try {
    const cart = await addToCart(
      req.userId!,
      parsed.data.dish_id,
      parsed.data.quantity,
      expectedVersion,
    );
    res.status(201).json({ cart });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.patch('/cart/items/:dish_id', async (req: AuthenticatedRequest, res) => {
  const parsed = UpdateCartItemSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid quantity payload', details: parsed.error.flatten() });
    return;
  }
  const expectedVersion =
    typeof req.body?.expected_version === 'number' ? req.body.expected_version : undefined;
  try {
    const cart = await updateCartItemQuantity(
      req.userId!,
      String(req.params.dish_id),
      parsed.data.quantity,
      expectedVersion,
    );
    res.json({ cart });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.delete('/cart/items/:dish_id', async (req: AuthenticatedRequest, res) => {
  const expectedVersion =
    typeof req.body?.expected_version === 'number' ? req.body.expected_version : undefined;
  try {
    const cart = await removeFromCart(
      req.userId!,
      String(req.params.dish_id),
      expectedVersion,
    );
    res.json({ cart });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.delete('/cart', async (req: AuthenticatedRequest, res) => {
  const expectedVersion =
    typeof req.body?.expected_version === 'number' ? req.body.expected_version : undefined;
  try {
    const cart = await clearCart(req.userId!, expectedVersion);
    res.json({ cart });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.post('/cart/coupon', async (req: AuthenticatedRequest, res) => {
  const couponCode =
    typeof req.body?.coupon_code === 'string' ? req.body.coupon_code.trim() : '';
  if (!couponCode) {
    res.status(400).json({ error: 'coupon_code is required', code: 'coupon_invalid' });
    return;
  }
  const expectedVersion =
    typeof req.body?.expected_version === 'number' ? req.body.expected_version : undefined;
  try {
    const cart = await applyCouponToCart(req.userId!, couponCode, expectedVersion);
    res.json({ cart });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.delete('/cart/coupon', async (req: AuthenticatedRequest, res) => {
  const expectedVersion =
    typeof req.body?.expected_version === 'number' ? req.body.expected_version : undefined;
  try {
    const cart = await removeCouponFromCart(req.userId!, expectedVersion);
    res.json({ cart });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.post('/orders/preview', async (req: AuthenticatedRequest, res) => {
  try {
    const maxBudget =
      typeof req.body?.max_budget === 'number' && req.body.max_budget > 0
        ? req.body.max_budget
        : undefined;
    const couponCode =
      typeof req.body?.coupon_code === 'string' && req.body.coupon_code.trim()
        ? req.body.coupon_code.trim()
        : undefined;
    const preview = await previewOrder(req.userId!, maxBudget, couponCode);
    res.json({ preview });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.post('/coupons/validate', async (req: AuthenticatedRequest, res) => {
  try {
    const couponCode =
      typeof req.body?.coupon_code === 'string' ? req.body.coupon_code : '';
    const cart = await getCart(req.userId!);
    const result = await validateAndComputeCoupon(
      req.userId!,
      cart.totalAmount,
      couponCode,
    );
    res.json({
      coupon_code: result.couponCode,
      subtotalAmount: result.subtotalAmount,
      discountAmount: result.discountAmount,
      totalAmount: result.finalTotal,
    });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.get('/coupons/applicable', async (req: AuthenticatedRequest, res) => {
  try {
    const cart = await getCart(req.userId!);
    const coupons = await listApplicableCoupons(req.userId!, cart.totalAmount);
    res.json({ coupons });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.post('/orders', async (req: AuthenticatedRequest, res) => {
  try {
    const confirmationId =
      typeof req.body?.confirmation_id === 'string' ? req.body.confirmation_id : '';
    const highValueConfirmed =
      req.body?.high_value_confirmed === true || req.body?.extra_confirmed === true;
    const order = await placeOrder(req.userId!, confirmationId, highValueConfirmed);
    res.status(201).json({ order });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.get('/orders', async (req: AuthenticatedRequest, res) => {
  try {
    const orders = await listOrders(req.userId!);
    res.json({ orders });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.get('/orders/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const order = await trackOrder(req.userId!, String(req.params.id));
    res.json({ order });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.get('/usual-orders', async (req: AuthenticatedRequest, res) => {
  try {
    const usual_orders = await getUsualOrders(req.userId!);
    res.json({ usual_orders });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.post('/orders/:id/reorder', async (req: AuthenticatedRequest, res) => {
  try {
    const result = await reorderFromPast(req.userId!, String(req.params.id));
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.post('/orders/:id/stream-token', async (req: AuthenticatedRequest, res) => {
  try {
    const order = await trackOrder(req.userId!, String(req.params.id));
    const streamToken = signStreamToken(req.userId!, order.id);
    res.json({ streamToken, expiresInSeconds: 900 });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.post('/orders/:id/cancel', async (req: AuthenticatedRequest, res) => {
  try {
    const order = await cancelOrder(req.userId!, String(req.params.id));
    res.json({ order });
  } catch (err) {
    handleError(res, err);
  }
});
