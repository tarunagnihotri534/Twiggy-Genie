import crypto from 'crypto';
import {
  SearchRestaurantsQuery,
  GetMenuQuery,
  CITY_COORDINATES,
  HIGH_VALUE_ORDER_THRESHOLD,
  checkDishGuardrails,
  checkCartGuardrails,
  sanitizeUntrustedText,
} from '@twiggy/shared';
import { prisma } from '../lib/prisma';
import { getCatalogue } from './catalogue';
import { calculateDeliveryEta, calculateTravelMinutes } from './eta';
import { calculateOrderStatus } from './orderStatus';

export function computeCartSnapshotHash(
  restaurantId: string | null,
  items: Array<{ dish_id: string; quantity: number }>,
  totalAmount: number,
): string {
  const normalized = items
    .map((i) => `${i.dish_id}:${i.quantity}`)
    .sort()
    .join('|');
  return crypto
    .createHash('sha256')
    .update(`${restaurantId ?? ''}::${totalAmount}::${normalized}`)
    .digest('hex');
}

async function invalidateConfirmations(userId: string) {
  await prisma.orderConfirmation.updateMany({
    where: { userId, used: false },
    data: { used: true },
  });
}

export class CommerceError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'CommerceError';
  }
}

async function getUserProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      city: true,
      lat: true,
      lng: true,
      diet: true,
      allergens: true,
      defaultBudget: true,
    },
  });
  if (!user) {
    throw new CommerceError(404, 'USER_NOT_FOUND', 'User not found');
  }
  const fallback = CITY_COORDINATES[user.city];
  return {
    id: user.id,
    city: user.city,
    lat: user.lat ?? fallback?.lat ?? null,
    lng: user.lng ?? fallback?.lng ?? null,
    diet: user.diet ?? 'nonveg',
    allergens: user.allergens ?? [],
    defaultBudget: user.defaultBudget ?? null,
  };
}

export async function searchRestaurants(
  userId: string,
  filters: SearchRestaurantsQuery,
) {
  const userLoc = await getUserProfile(userId);
  const targetCity = filters.city ?? userLoc.city;
  const catalogue = await getCatalogue();

  const restaurants = catalogue
    ? catalogue.restaurants
        .filter((r) => {
          if (r.city.toLowerCase() !== targetCity.toLowerCase()) return false;
          if (filters.cuisine && r.cuisine.toLowerCase() !== filters.cuisine.toLowerCase()) return false;
          if (filters.minRating !== undefined && r.rating < filters.minRating) return false;
          if (filters.openOnly && !r.is_open) return false;
          if (filters.query) {
            const q = filters.query.toLowerCase();
            if (!r.name.toLowerCase().includes(q) && !r.cuisine.toLowerCase().includes(q)) return false;
          }
          const rDishes = catalogue.dishesByRestaurant.get(r.id) ?? [];
          if (filters.veg || filters.maxPrice !== undefined) {
            const hasMatch = rDishes.some(
              (d) =>
                (filters.veg ? d.veg_type === 'veg' : true) &&
                (filters.maxPrice !== undefined ? d.price <= filters.maxPrice : true),
            );
            if (!hasMatch) return false;
          }
          return true;
        })
        .map((r) => ({ ...r, dishes: catalogue.dishesByRestaurant.get(r.id) ?? [] }))
    : await prisma.restaurant.findMany({
        where: {
          city: { equals: targetCity, mode: 'insensitive' },
          ...(filters.cuisine
            ? { cuisine: { equals: filters.cuisine, mode: 'insensitive' } }
            : {}),
          ...(filters.minRating !== undefined
            ? { rating: { gte: filters.minRating } }
            : {}),
          ...(filters.openOnly ? { is_open: true } : {}),
          ...(filters.query
            ? {
                OR: [
                  { name: { contains: filters.query, mode: 'insensitive' } },
                  { cuisine: { contains: filters.query, mode: 'insensitive' } },
                ],
              }
            : {}),
          ...(filters.veg || filters.maxPrice !== undefined
            ? {
                dishes: {
                  some: {
                    ...(filters.veg ? { veg_type: 'veg' } : {}),
                    ...(filters.maxPrice !== undefined
                      ? { price: { lte: filters.maxPrice } }
                      : {}),
                  },
                },
              }
            : {}),
        },
        include: {
          dishes: {
            select: {
              id: true,
              name: true,
              veg_type: true,
              jain_friendly: true,
              allergens: true,
              prep_minutes: true,
              price: true,
            },
          },
        },
        orderBy: { rating: 'desc' },
      });

  const results = restaurants
    .map((r) => {
      const avgPrep =
        r.dishes.length > 0
          ? Math.round(
              r.dishes.reduce((sum, d) => sum + d.prep_minutes, 0) /
                r.dishes.length,
            )
          : 20;
      const estimatedEtaMinutes = calculateDeliveryEta(
        avgPrep,
        userLoc.lat,
        userLoc.lng,
        r.lat,
        r.lng,
      );
      const safeDishesCount = r.dishes.filter(
        (d) => checkDishGuardrails(userLoc, d) === null,
      ).length;
      const sanitizedDesc = sanitizeUntrustedText(r.description);
      return {
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        description: sanitizedDesc,
        description_untrusted: sanitizedDesc,
        lat: r.lat,
        lng: r.lng,
        rating: r.rating,
        open_hours: r.open_hours,
        is_open: r.is_open,
        price_band: r.price_band,
        estimated_eta_minutes: estimatedEtaMinutes,
        safe_dishes_count: safeDishesCount,
      };
    })
    .filter((r) =>
      filters.maxEtaMinutes !== undefined
        ? r.estimated_eta_minutes <= filters.maxEtaMinutes
        : true,
    );

  return results;
}

export async function getRestaurantMenu(
  userId: string,
  restaurantId: string,
  filters: GetMenuQuery = {},
) {
  const userLoc = await getUserProfile(userId);
  const catalogue = await getCatalogue();

  const restaurant = catalogue
    ? catalogue.restaurantById.get(restaurantId) ?? null
    : await prisma.restaurant.findUnique({ where: { id: restaurantId } });
  if (!restaurant) {
    throw new CommerceError(404, 'RESTAURANT_NOT_FOUND', `Restaurant ${restaurantId} not found`);
  }

  const dishes = catalogue
    ? (catalogue.dishesByRestaurant.get(restaurantId) ?? []).filter((d) => {
        if (filters.veg_type && d.veg_type !== filters.veg_type) return false;
        if (filters.jain_friendly !== undefined && d.jain_friendly !== filters.jain_friendly) return false;
        if (filters.maxPrice !== undefined && d.price > filters.maxPrice) return false;
        if (filters.maxSpice !== undefined && d.spice_level > filters.maxSpice) return false;
        return true;
      })
    : await prisma.dish.findMany({
        where: {
          restaurant_id: restaurantId,
          ...(filters.veg_type ? { veg_type: filters.veg_type } : {}),
          ...(filters.jain_friendly !== undefined
            ? { jain_friendly: filters.jain_friendly }
            : {}),
          ...(filters.maxPrice !== undefined
            ? { price: { lte: filters.maxPrice } }
            : {}),
          ...(filters.maxSpice !== undefined
            ? { spice_level: { lte: filters.maxSpice } }
            : {}),
        },
        orderBy: [{ rating: 'desc' }, { price: 'asc' }],
      });

  const travelMinutes = calculateTravelMinutes(
    userLoc.lat,
    userLoc.lng,
    restaurant.lat,
    restaurant.lng,
  );

  const sanitizedDesc = sanitizeUntrustedText(restaurant.description);
  return {
    restaurant: {
      ...restaurant,
      description: sanitizedDesc,
      description_untrusted: sanitizedDesc,
    },
    dishes: dishes.map((d) => {
      const violation = checkDishGuardrails(userLoc, d);
      return {
        ...d,
        name: sanitizeUntrustedText(d.name),
        estimated_eta_minutes: d.prep_minutes + travelMinutes,
        blocked_reason: violation ? `${violation.code}: ${violation.reason}` : null,
      };
    }),
  };
}

export async function getCart(userId: string) {
  const userLoc = await getUserProfile(userId);
  let cart = await prisma.cart.findUnique({
    where: { userId },
    include: {
      restaurant: true,
      items: {
        include: { dish: true },
        orderBy: { dish_id: 'asc' },
      },
    },
  });

  if (!cart) {
    cart = await prisma.cart.create({
      data: { userId },
      include: {
        restaurant: true,
        items: {
          include: { dish: true },
          orderBy: { dish_id: 'asc' },
        },
      },
    });
  }

  const totalAmount = cart.items.reduce(
    (sum, item) => sum + item.dish.price * item.quantity,
    0,
  );
  const maxPrep =
    cart.items.length > 0
      ? Math.max(...cart.items.map((i) => i.dish.prep_minutes))
      : 0;
  const estimatedEtaMinutes =
    cart.restaurant && cart.items.length > 0
      ? calculateDeliveryEta(
          maxPrep,
          userLoc.lat,
          userLoc.lng,
          cart.restaurant.lat,
          cart.restaurant.lng,
        )
      : 0;

  return {
    id: cart.id,
    userId: cart.userId,
    restaurant_id: cart.restaurant_id,
    restaurant: cart.restaurant,
    items: cart.items.map((item) => ({
      dish_id: item.dish_id,
      name: item.dish.name,
      veg_type: item.dish.veg_type,
      jain_friendly: item.dish.jain_friendly,
      spice_level: item.dish.spice_level,
      allergens: item.dish.allergens,
      price: item.dish.price,
      prep_minutes: item.dish.prep_minutes,
      quantity: item.quantity,
      lineTotal: item.dish.price * item.quantity,
    })),
    totalAmount,
    estimatedEtaMinutes,
  };
}

export async function addToCart(
  userId: string,
  dishId: string,
  quantity: number,
) {
  const user = await getUserProfile(userId);
  const dish = await prisma.dish.findUnique({
    where: { id: dishId },
    include: { restaurant: true },
  });
  if (!dish) {
    throw new CommerceError(404, 'DISH_NOT_FOUND', `Dish ${dishId} not found`);
  }
  if (!dish.restaurant.is_open) {
    throw new CommerceError(
      400,
      'restaurant_closed',
      `Restaurant ${dish.restaurant.name} (${dish.restaurant.id}) is currently closed and cannot take orders`,
    );
  }

  const violation = checkDishGuardrails(user, dish);
  if (violation) {
    throw new CommerceError(400, violation.code, violation.reason, {
      dish_id: dish.id,
      ...(violation.matched_allergens
        ? { matched_allergens: violation.matched_allergens }
        : {}),
    });
  }

  let cart = await prisma.cart.findUnique({
    where: { userId },
    include: { items: true },
  });
  if (!cart) {
    cart = await prisma.cart.create({
      data: { userId },
      include: { items: true },
    });
  }

  if (
    cart.restaurant_id &&
    cart.restaurant_id !== dish.restaurant_id &&
    cart.items.length > 0
  ) {
    const catalogue = await getCatalogue();
    const currentRest = catalogue
      ? catalogue.restaurantById.get(cart.restaurant_id)
      : await prisma.restaurant.findUnique({
          where: { id: cart.restaurant_id },
          select: { id: true, name: true },
        });
    const currentName = currentRest?.name ?? cart.restaurant_id;
    throw new CommerceError(
      409,
      'different_restaurant_cart',
      `Your cart has items from ${currentName}. Start a new cart with ${dish.restaurant.name}?`,
      {
        current_restaurant: { id: cart.restaurant_id, name: currentName },
        new_restaurant: { id: dish.restaurant.id, name: dish.restaurant.name },
        requested_dish: { id: dish.id, name: dish.name, quantity },
      },
    );
  }

  await prisma.cart.update({
    where: { id: cart.id },
    data: { restaurant_id: dish.restaurant_id },
  });

  const existingItem = cart.items.find((i) => i.dish_id === dishId);
  if (existingItem) {
    await prisma.cartItem.update({
      where: { id: existingItem.id },
      data: { quantity: existingItem.quantity + quantity },
    });
  } else {
    await prisma.cartItem.create({
      data: {
        cartId: cart.id,
        dish_id: dishId,
        quantity,
      },
    });
  }

  await invalidateConfirmations(userId);
  return getCart(userId);
}

export async function updateCartItemQuantity(
  userId: string,
  dishId: string,
  quantity: number,
) {
  const cart = await prisma.cart.findUnique({
    where: { userId },
    include: { items: true },
  });
  if (!cart) {
    throw new CommerceError(404, 'CART_NOT_FOUND', 'Cart not found');
  }

  const existing = cart.items.find((i) => i.dish_id === dishId);
  if (!existing) {
    throw new CommerceError(404, 'ITEM_NOT_IN_CART', `Dish ${dishId} is not in your cart`);
  }

  if (quantity <= 0) {
    await prisma.cartItem.delete({ where: { id: existing.id } });
    const remaining = cart.items.filter((i) => i.dish_id !== dishId);
    if (remaining.length === 0) {
      await prisma.cart.update({
        where: { id: cart.id },
        data: { restaurant_id: null },
      });
    }
  } else {
    await prisma.cartItem.update({
      where: { id: existing.id },
      data: { quantity },
    });
  }

  await invalidateConfirmations(userId);
  return getCart(userId);
}

export async function clearCart(userId: string) {
  const cart = await prisma.cart.findUnique({ where: { userId } });
  if (cart) {
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    await prisma.cart.update({
      where: { id: cart.id },
      data: { restaurant_id: null },
    });
  }
  await invalidateConfirmations(userId);
  return getCart(userId);
}

export async function previewOrder(userId: string, maxBudget?: number) {
  const user = await getUserProfile(userId);
  const cart = await getCart(userId);
  if (!cart.restaurant || cart.items.length === 0) {
    throw new CommerceError(400, 'empty_cart', 'Your cart is empty');
  }
  if (!cart.restaurant.is_open) {
    throw new CommerceError(
      400,
      'restaurant_closed',
      `Restaurant ${cart.restaurant.name} is currently closed and cannot take orders`,
    );
  }

  const violations = checkCartGuardrails(
    user,
    cart.items.map((i) => ({
      id: i.dish_id,
      name: i.name,
      veg_type: i.veg_type,
      jain_friendly: i.jain_friendly,
      allergens: i.allergens,
    })),
  );
  if (violations.length > 0) {
    throw new CommerceError(400, violations[0].code, violations[0].reason, {
      dish_id: violations[0].dish_id,
      ...(violations[0].matched_allergens
        ? { matched_allergens: violations[0].matched_allergens }
        : {}),
    });
  }

  const hasExplicitBudget = typeof maxBudget === 'number' && maxBudget > 0;
  const hasProfileBudget =
    typeof user.defaultBudget === 'number' && user.defaultBudget > 0;
  const effectiveLimit =
    hasExplicitBudget && hasProfileBudget
      ? Math.min(maxBudget!, user.defaultBudget!)
      : hasExplicitBudget
        ? maxBudget!
        : hasProfileBudget
          ? user.defaultBudget!
          : null;

  if (effectiveLimit !== null && cart.totalAmount > effectiveLimit) {
    const candidates = await prisma.dish.findMany({
      where: {
        restaurant_id: cart.restaurant.id,
        price: { lte: effectiveLimit },
      },
      orderBy: { price: 'asc' },
    });
    const cheapestSwaps = candidates
      .filter((d) => checkDishGuardrails(user, d) === null)
      .slice(0, 3)
      .map((d) => ({ id: d.id, name: d.name, price: d.price }));

    throw new CommerceError(
      400,
      'budget_exceeded',
      `Cart total ₹${cart.totalAmount} exceeds your budget limit of ₹${effectiveLimit}. Suggest cheaper swaps or ask the user.`,
      {
        total: cart.totalAmount,
        limit: effectiveLimit,
        cheapest_swaps: cheapestSwaps,
      },
    );
  }

  const cartSnapshotHash = computeCartSnapshotHash(
    cart.restaurant_id,
    cart.items,
    cart.totalAmount,
  );
  const requiresHighValueConfirmation =
    cart.totalAmount > HIGH_VALUE_ORDER_THRESHOLD;
  const expiresAt = new Date(Date.now() + 5 * 60_000);

  await invalidateConfirmations(userId);

  const confirmation = await prisma.orderConfirmation.create({
    data: {
      userId,
      cartSnapshotHash,
      totalAmount: cart.totalAmount,
      requiresExtraConfirm: requiresHighValueConfirmation,
      extraConfirmed: false,
      used: false,
      expiresAt,
    },
  });

  return {
    confirmation_id: confirmation.id,
    restaurant: {
      id: cart.restaurant.id,
      name: cart.restaurant.name,
      city: cart.restaurant.city,
    },
    items: cart.items,
    totalAmount: cart.totalAmount,
    estimatedEtaMinutes: cart.estimatedEtaMinutes,
    requiresExtraConfirm: requiresHighValueConfirmation,
    requires_high_value_confirmation: requiresHighValueConfirmation,
    expiresAt: confirmation.expiresAt.toISOString(),
  };
}

export async function placeOrder(
  userId: string,
  confirmationId: string,
  highValueConfirmed: boolean = false,
) {
  if (!confirmationId) {
    throw new CommerceError(
      400,
      'confirmation_invalid',
      'A valid confirmation_id from preview_order is required to place an order',
    );
  }

  const confirmation = await prisma.orderConfirmation.findFirst({
    where: { id: confirmationId, userId },
  });

  if (!confirmation) {
    throw new CommerceError(
      400,
      'confirmation_invalid',
      'Confirmation ID not found for this user',
    );
  }
  if (confirmation.used) {
    throw new CommerceError(
      400,
      'confirmation_invalid',
      'Confirmation ID has already been used or invalidated by a cart change',
    );
  }
  if (confirmation.expiresAt.getTime() <= Date.now()) {
    throw new CommerceError(
      400,
      'confirmation_expired',
      'Confirmation ID has expired; please call preview_order again',
    );
  }

  const user = await getUserProfile(userId);
  const cart = await getCart(userId);
  if (!cart.restaurant || cart.items.length === 0) {
    throw new CommerceError(400, 'empty_cart', 'Your cart is empty');
  }
  if (!cart.restaurant.is_open) {
    throw new CommerceError(
      400,
      'restaurant_closed',
      `Restaurant ${cart.restaurant.name} is currently closed and cannot take orders`,
    );
  }

  const violations = checkCartGuardrails(
    user,
    cart.items.map((i) => ({
      id: i.dish_id,
      name: i.name,
      veg_type: i.veg_type,
      jain_friendly: i.jain_friendly,
      allergens: i.allergens,
    })),
  );
  if (violations.length > 0) {
    throw new CommerceError(400, violations[0].code, violations[0].reason, {
      dish_id: violations[0].dish_id,
      ...(violations[0].matched_allergens
        ? { matched_allergens: violations[0].matched_allergens }
        : {}),
    });
  }

  if (cart.totalAmount > HIGH_VALUE_ORDER_THRESHOLD && highValueConfirmed !== true) {
    throw new CommerceError(
      400,
      'confirmation_required_high_value',
      `Order total (₹${cart.totalAmount}) exceeds ₹${HIGH_VALUE_ORDER_THRESHOLD}. Explicit high_value_confirmed=true is required after a separate confirmation.`,
      { total: cart.totalAmount, threshold: HIGH_VALUE_ORDER_THRESHOLD },
    );
  }

  const currentHash = computeCartSnapshotHash(
    cart.restaurant_id,
    cart.items,
    cart.totalAmount,
  );
  if (currentHash !== confirmation.cartSnapshotHash) {
    throw new CommerceError(
      400,
      'confirmation_invalid',
      'Your cart changed after preview_order; please preview the order again',
    );
  }

  const order = await prisma.$transaction(async (tx) => {
    const claimed = await tx.orderConfirmation.updateMany({
      where: { id: confirmation.id, userId, used: false },
      data: { used: true, extraConfirmed: highValueConfirmed },
    });
    if (claimed.count !== 1) {
      throw new CommerceError(
        400,
        'confirmation_invalid',
        'Confirmation ID has already been used',
      );
    }

    const created = await tx.order.create({
      data: {
        userId,
        restaurant_id: cart.restaurant!.id,
        totalAmount: cart.totalAmount,
        etaMinutes: cart.estimatedEtaMinutes,
        items: {
          create: cart.items.map((item) => ({
            dish_id: item.dish_id,
            name: item.name,
            price: item.price,
            quantity: item.quantity,
          })),
        },
      },
      include: {
        items: true,
        restaurant: true,
      },
    });

    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    await tx.cart.update({
      where: { id: cart.id },
      data: { restaurant_id: null },
    });

    return created;
  });

  return {
    ...order,
    status: calculateOrderStatus(order.placedAt, order.etaMinutes, order.cancelled),
  };
}

export async function listOrders(userId: string) {
  const orders = await prisma.order.findMany({
    where: { userId },
    include: { items: true, restaurant: true },
    orderBy: { placedAt: 'desc' },
  });

  return orders.map((o) => ({
    ...o,
    status: calculateOrderStatus(o.placedAt, o.etaMinutes, o.cancelled),
  }));
}

export async function trackOrder(userId: string, orderId: string) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
    include: { items: true, restaurant: true },
  });
  if (!order) {
    throw new CommerceError(404, 'ORDER_NOT_FOUND', `Order ${orderId} not found`);
  }

  return {
    ...order,
    status: calculateOrderStatus(order.placedAt, order.etaMinutes, order.cancelled),
  };
}

export async function cancelOrder(userId: string, orderId: string) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
    include: { items: true, restaurant: true },
  });
  if (!order) {
    throw new CommerceError(404, 'ORDER_NOT_FOUND', `Order ${orderId} not found`);
  }

  const currentStatus = calculateOrderStatus(
    order.placedAt,
    order.etaMinutes,
    order.cancelled,
  );
  if (currentStatus === 'CANCELLED') {
    throw new CommerceError(400, 'ALREADY_CANCELLED', 'Order is already cancelled');
  }
  if (currentStatus === 'DELIVERED' || currentStatus === 'OUT_FOR_DELIVERY') {
    throw new CommerceError(
      400,
      'CANNOT_CANCEL',
      `Cannot cancel order in ${currentStatus} status`,
    );
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: { cancelled: true },
    include: { items: true, restaurant: true },
  });

  return {
    ...updated,
    status: calculateOrderStatus(updated.placedAt, updated.etaMinutes, updated.cancelled),
  };
}
