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
  searchRestaurants,
  getRestaurantMenu,
  getCart,
  addToCart,
  updateCartItemQuantity,
  clearCart,
  previewOrder,
  placeOrder,
  listOrders,
  trackOrder,
  cancelOrder,
} from '../services/commerce';
import { getSuggestions } from '../services/suggestions';

export const commerceRouter = Router();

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
    const restaurants = await searchRestaurants(req.userId!, parsed.data);
    res.json({ restaurants });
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
  try {
    const cart = await addToCart(req.userId!, parsed.data.dish_id, parsed.data.quantity);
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
  try {
    const cart = await updateCartItemQuantity(
      req.userId!,
      String(req.params.dish_id),
      parsed.data.quantity,
    );
    res.json({ cart });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.delete('/cart', async (req: AuthenticatedRequest, res) => {
  try {
    const cart = await clearCart(req.userId!);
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
    const preview = await previewOrder(req.userId!, maxBudget);
    res.json({ preview });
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

commerceRouter.post('/orders/:id/cancel', async (req: AuthenticatedRequest, res) => {
  try {
    const order = await cancelOrder(req.userId!, String(req.params.id));
    res.json({ order });
  } catch (err) {
    handleError(res, err);
  }
});
