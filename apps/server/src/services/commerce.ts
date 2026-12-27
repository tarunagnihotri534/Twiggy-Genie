import crypto from 'crypto';
import {
  SearchRestaurantsQuery,
  GetMenuQuery,
  CITY_COORDINATES,
  HIGH_VALUE_ORDER_THRESHOLD,
  sanitizeUntrustedText,
} from '@twiggy/shared';
import {
  checkDishWithAiGuardrails,
  checkCartWithAiGuardrails,
  getAiWarningForDish,
  isRestaurantInjectionSuspected,
} from './aiFlags';
import { prisma } from '../lib/prisma';
import { getCatalogue } from './catalogue';
import { calculateDeliveryEta, calculateTravelMinutes } from './eta';
import { calculateOrderStatus } from './orderStatus';

export function computeCartSnapshotHash(
  restaurantId: string | null,
  items: Array<{ dish_id: string; quantity: number }>,
  totalAmount: number,
  couponCode?: string | null,
): string {
  const normalized = items
    .map((i) => `${i.dish_id}:${i.quantity}`)
    .sort()
    .join('|');
  const couponPart = couponCode ? `::${couponCode.trim().toUpperCase()}` : '';
  return crypto
    .createHash('sha256')
    .update(`${restaurantId ?? ''}::${totalAmount}::${normalized}${couponPart}`)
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
        (d) => checkDishWithAiGuardrails(userLoc, d) === null,
      ).length;
      const injectionHidden = isRestaurantInjectionSuspected(r.id);
      const sanitizedDesc = injectionHidden
        ? '[Description hidden by AI check]'
        : sanitizeUntrustedText(r.description);

      let aiScreening:
        | { status: 'blocked' | 'warning' | 'injection_hidden'; message: string; source: 'ai_check' }
        | undefined;
      if (injectionHidden) {
        aiScreening = {
          status: 'injection_hidden',
          message: 'Restaurant description hidden (AI check)',
          source: 'ai_check',
        };
      } else {
        const aiBlockedCount = r.dishes.filter(
          (d) => checkDishWithAiGuardrails(userLoc, d)?.is_ai_flag,
        ).length;
        const aiWarnCount = r.dishes.filter(
          (d) =>
            checkDishWithAiGuardrails(userLoc, d) === null &&
            getAiWarningForDish(userLoc, d) !== null,
        ).length;
        if (aiBlockedCount > 0) {
          aiScreening = {
            status: 'blocked',
            message: `${aiBlockedCount} dish(es) flagged by AI check`,
            source: 'ai_check',
          };
        } else if (aiWarnCount > 0) {
          aiScreening = {
            status: 'warning',
            message: `${aiWarnCount} dish(es) have low-confidence AI warnings`,
            source: 'ai_check',
          };
        }
      }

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
        ...(aiScreening ? { ai_screening: aiScreening } : {}),
      };
    })
    .filter((r) =>
      filters.maxEtaMinutes !== undefined
        ? r.estimated_eta_minutes <= filters.maxEtaMinutes
        : true,
    );

  return results;
}

export type HiddenReasonKey =
  | 'allergen'
  | 'diet'
  | 'over_budget'
  | 'restaurant_closed'
  | 'too_slow';

export interface HiddenReasonBucket {
  reason: HiddenReasonKey;
  label: string;
  count: number;
  examples: string[];
}

export interface HiddenSummary {
  total_hidden: number;
  summary_text: string;
  by_reason: HiddenReasonBucket[];
}

function createEmptyHiddenBuckets(): Record<
  HiddenReasonKey,
  { label: string; count: number; examples: string[] }
> {
  return {
    allergen: { label: 'contain allergen', count: 0, examples: [] },
    diet: { label: 'violate diet', count: 0, examples: [] },
    over_budget: { label: 'over budget', count: 0, examples: [] },
    restaurant_closed: { label: 'restaurant closed', count: 0, examples: [] },
    too_slow: { label: 'too slow', count: 0, examples: [] },
  };
}

function recordHidden(
  buckets: Record<HiddenReasonKey, { label: string; count: number; examples: string[] }>,
  key: HiddenReasonKey,
  dishName: string,
  detailLabel?: string,
) {
  const b = buckets[key];
  b.count += 1;
  if (detailLabel && key === 'allergen' && b.count === 1) {
    b.label = detailLabel;
  }
  const cleanName = sanitizeUntrustedText(dishName);
  if (cleanName && b.examples.length < 5 && !b.examples.includes(cleanName)) {
    b.examples.push(cleanName);
  }
}

function finalizeHiddenSummary(
  buckets: Record<HiddenReasonKey, { label: string; count: number; examples: string[] }>,
  totalHidden: number,
): HiddenSummary {
  const by_reason: HiddenReasonBucket[] = (Object.keys(buckets) as HiddenReasonKey[])
    .filter((k) => buckets[k].count > 0)
    .map((k) => ({
      reason: k,
      label: buckets[k].label,
      count: buckets[k].count,
      examples: buckets[k].examples,
    }));

  const summary_text =
    totalHidden > 0
      ? `Hid ${totalHidden} dish${totalHidden === 1 ? '' : 'es'}: ${by_reason
          .map((b) => `${b.count} ${b.label}`)
          .join(', ')}`
      : 'All dishes match your guardrails';

  return { total_hidden: totalHidden, summary_text, by_reason };
}

export async function searchRestaurantsWithSummary(
  userId: string,
  filters: SearchRestaurantsQuery,
) {
  const userLoc = await getUserProfile(userId);
  const targetCity = filters.city ?? userLoc.city;
  const effectiveBudget =
    filters.maxPrice !== undefined && userLoc.defaultBudget !== null
      ? Math.min(filters.maxPrice, userLoc.defaultBudget)
      : (filters.maxPrice ?? userLoc.defaultBudget ?? null);

  const restaurants = await searchRestaurants(userId, filters);

  // Compute compact hidden_summary across the city/filtered restaurants
  const catalogue = await getCatalogue();
  const cityRestaurants = catalogue
    ? catalogue.restaurants
        .filter((r) => {
          if (r.city.toLowerCase() !== targetCity.toLowerCase()) return false;
          if (filters.cuisine && r.cuisine.toLowerCase() !== filters.cuisine.toLowerCase())
            return false;
          if (filters.query) {
            const q = filters.query.toLowerCase();
            if (!r.name.toLowerCase().includes(q) && !r.cuisine.toLowerCase().includes(q))
              return false;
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
          ...(filters.query
            ? {
                OR: [
                  { name: { contains: filters.query, mode: 'insensitive' } },
                  { cuisine: { contains: filters.query, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        include: { dishes: true },
      });

  const buckets = createEmptyHiddenBuckets();
  let totalHidden = 0;

  for (const r of cityRestaurants) {
    const travel = calculateTravelMinutes(userLoc.lat, userLoc.lng, r.lat, r.lng);
    for (const d of r.dishes) {
      let hiddenForAnyReason = false;
      const violation = checkDishWithAiGuardrails(userLoc, d);
      if (violation?.code === 'allergen_blocked') {
        const allergenTag = violation.matched_allergens?.join(', ');
        const label = violation.is_ai_flag
          ? allergenTag
            ? `possibly contain ${allergenTag} (AI check)`
            : 'possibly contain allergen (AI check)'
          : allergenTag
            ? `contain ${allergenTag}`
            : 'contain allergen';
        recordHidden(buckets, 'allergen', d.name, label);
        hiddenForAnyReason = true;
      } else if (violation?.code === 'diet_violation') {
        const label = violation.is_ai_flag
          ? userLoc.diet === 'jain'
            ? 'may not be Jain (AI check)'
            : `may violate ${userLoc.diet} diet (AI check)`
          : userLoc.diet === 'jain'
            ? 'are not Jain'
            : `violate ${userLoc.diet} diet`;
        recordHidden(buckets, 'diet', d.name, label);
        hiddenForAnyReason = true;
      } else if (!r.is_open) {
        recordHidden(buckets, 'restaurant_closed', d.name);
        hiddenForAnyReason = true;
      } else if (effectiveBudget !== null && d.price > effectiveBudget) {
        recordHidden(buckets, 'over_budget', d.name);
        hiddenForAnyReason = true;
      } else if (
        filters.maxEtaMinutes !== undefined &&
        d.prep_minutes + travel > filters.maxEtaMinutes
      ) {
        recordHidden(buckets, 'too_slow', d.name);
        hiddenForAnyReason = true;
      }
      if (hiddenForAnyReason) totalHidden += 1;
    }
  }

  return {
    restaurants,
    hidden_summary: finalizeHiddenSummary(buckets, totalHidden),
  };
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

  const injectionHidden = isRestaurantInjectionSuspected(restaurant.id);
  const sanitizedDesc = injectionHidden
    ? '[Description hidden by AI check]'
    : sanitizeUntrustedText(restaurant.description);
  const effectiveBudget =
    filters.maxPrice !== undefined && userLoc.defaultBudget !== null
      ? Math.min(filters.maxPrice, userLoc.defaultBudget)
      : (filters.maxPrice ?? userLoc.defaultBudget ?? null);

  const buckets = createEmptyHiddenBuckets();
  let totalHidden = 0;

  const mappedDishes = dishes.map((d) => {
    const violation = checkDishWithAiGuardrails(userLoc, d);
    const eta = d.prep_minutes + travelMinutes;

    if (violation?.code === 'allergen_blocked') {
      const allergenTag = violation.matched_allergens?.join(', ');
      const label = violation.is_ai_flag
        ? allergenTag
          ? `possibly contain ${allergenTag} (AI check)`
          : 'possibly contain allergen (AI check)'
        : allergenTag
          ? `contain ${allergenTag}`
          : 'contain allergen';
      recordHidden(buckets, 'allergen', d.name, label);
      totalHidden += 1;
    } else if (violation?.code === 'diet_violation') {
      const label = violation.is_ai_flag
        ? userLoc.diet === 'jain'
          ? 'may not be Jain (AI check)'
          : `may violate ${userLoc.diet} diet (AI check)`
        : userLoc.diet === 'jain'
          ? 'are not Jain'
          : `violate ${userLoc.diet} diet`;
      recordHidden(buckets, 'diet', d.name, label);
      totalHidden += 1;
    } else if (!restaurant.is_open) {
      recordHidden(buckets, 'restaurant_closed', d.name);
      totalHidden += 1;
    } else if (effectiveBudget !== null && d.price > effectiveBudget) {
      recordHidden(buckets, 'over_budget', d.name);
      totalHidden += 1;
    }

    const aiWarning = !violation ? getAiWarningForDish(userLoc, d) : null;
    const aiScreening = violation?.is_ai_flag
      ? {
          status: 'blocked' as const,
          confidence: violation.confidence!,
          message: violation.reason,
          source: 'ai_check' as const,
        }
      : aiWarning;

    const blockedPrefix = violation?.blocked_reason ?? violation?.code;
    return {
      ...d,
      name: sanitizeUntrustedText(d.name),
      estimated_eta_minutes: eta,
      blocked_reason: violation ? `${blockedPrefix}: ${violation.reason}` : null,
      ...(aiScreening ? { ai_screening: aiScreening } : {}),
    };
  });

  return {
    restaurant: {
      ...restaurant,
      description: sanitizedDesc,
      description_untrusted: sanitizedDesc,
      ...(injectionHidden
        ? {
            ai_screening: {
              status: 'injection_hidden' as const,
              message: 'Description hidden (AI check)',
              source: 'ai_check' as const,
            },
          }
        : {}),
    },
    dishes: mappedDishes,
    hidden_summary: finalizeHiddenSummary(buckets, totalHidden),
  };
}

async function runInTx<T>(fn: (tx: any) => Promise<T>): Promise<T> {
  if (typeof (prisma as any).$transaction === 'function') {
    return (prisma as any).$transaction(fn);
  }
  return fn(prisma);
}

async function bumpCartVersion(
  tx: any,
  cart: { id: string; version?: number },
  expectedVersion?: number,
  extraData: Record<string, unknown> = {},
) {
  if (
    expectedVersion !== undefined &&
    typeof cart.version === 'number' &&
    cart.version !== expectedVersion
  ) {
    throw new CommerceError(
      409,
      'cart_conflict',
      'Cart was updated elsewhere. Refreshing latest cart.',
      { expectedVersion, currentVersion: cart.version },
    );
  }

  if (typeof tx.cart?.updateMany === 'function' && typeof cart.version === 'number') {
    const updated = await tx.cart.updateMany({
      where: { id: cart.id, version: cart.version },
      data: { ...extraData, version: { increment: 1 } },
    });
    if (updated.count !== 1) {
      throw new CommerceError(
        409,
        'cart_conflict',
        'Cart was updated concurrently. Please retry.',
      );
    }
    return;
  }

  if (Object.keys(extraData).length > 0 && typeof tx.cart?.update === 'function') {
    await tx.cart.update({
      where: { id: cart.id },
      data: extraData,
    });
  }
}

export async function getCart(
  userId: string,
  preloadedUser?: Awaited<ReturnType<typeof getUserProfile>>,
) {
  const user = preloadedUser ?? (await getUserProfile(userId));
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

  const mappedItems = cart.items.map((item) => ({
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
  }));

  const itemCount = mappedItems.reduce((sum, i) => sum + i.quantity, 0);
  const subtotalAmount = mappedItems.reduce((sum, i) => sum + i.lineTotal, 0);
  const warnings: string[] = [];

  let couponCode: string | null = (cart as any).couponCode ?? null;
  let discountAmount = 0;

  if (couponCode && subtotalAmount > 0) {
    try {
      const couponRes = await validateAndComputeCoupon(userId, subtotalAmount, couponCode);
      couponCode = couponRes.couponCode;
      discountAmount = couponRes.discountAmount;
    } catch (err) {
      const msg = err instanceof CommerceError ? err.message : 'Coupon is no longer valid';
      warnings.push(`Coupon ${couponCode} removed: ${msg}`);
      couponCode = null;
      discountAmount = 0;
      if (typeof prisma.cart?.update === 'function') {
        await prisma.cart.update({
          where: { id: cart.id },
          data: { couponCode: null },
        }).catch(() => {});
      }
    }
  } else if (couponCode && subtotalAmount === 0) {
    couponCode = null;
    if (typeof prisma.cart?.update === 'function') {
      await prisma.cart.update({
        where: { id: cart.id },
        data: { couponCode: null },
      }).catch(() => {});
    }
  }

  const fees = 0;
  const totalAmount = Math.max(0, subtotalAmount - discountAmount + fees);

  const maxPrep =
    cart.items.length > 0
      ? Math.max(...cart.items.map((i) => i.dish.prep_minutes))
      : 0;
  const estimatedEtaMinutes =
    cart.restaurant && cart.items.length > 0
      ? calculateDeliveryEta(
          maxPrep,
          user.lat,
          user.lng,
          cart.restaurant.lat,
          cart.restaurant.lng,
        )
      : 0;

  if (cart.restaurant && !cart.restaurant.is_open && mappedItems.length > 0) {
    warnings.push(`${cart.restaurant.name} is currently closed.`);
  }

  const violations = checkCartWithAiGuardrails(
    user,
    mappedItems.map((i) => ({
      id: i.dish_id,
      name: i.name,
      veg_type: i.veg_type,
      jain_friendly: i.jain_friendly,
      allergens: i.allergens,
    })),
  );
  for (const v of violations) {
    warnings.push(v.reason);
  }

  const limit =
    typeof user.defaultBudget === 'number' && user.defaultBudget > 0
      ? user.defaultBudget
      : null;
  const exceeded = limit !== null && totalAmount > limit;
  const nearLimit = limit !== null && !exceeded && totalAmount >= limit * 0.8;
  const percentage =
    limit !== null && limit > 0
      ? Math.min(100, Math.round((totalAmount / limit) * 100))
      : null;
  const remaining = limit !== null ? limit - totalAmount : null;

  if (exceeded && limit !== null) {
    warnings.push(
      `Cart total ₹${totalAmount} exceeds your ₹${limit} budget by ₹${totalAmount - limit}.`,
    );
  }

  const requiresHighValueConfirmation = totalAmount > HIGH_VALUE_ORDER_THRESHOLD;
  if (requiresHighValueConfirmation) {
    warnings.push(
      `Total exceeds ₹${HIGH_VALUE_ORDER_THRESHOLD}; a second high-value confirmation is required.`,
    );
  }

  return {
    id: cart.id,
    userId: cart.userId,
    version: typeof (cart as any).version === 'number' ? (cart as any).version : 1,
    restaurant_id: cart.restaurant_id,
    restaurant: cart.restaurant,
    items: mappedItems,
    itemCount,
    subtotalAmount,
    couponCode,
    discountAmount,
    fees,
    totalAmount,
    estimatedEtaMinutes,
    budgetStatus: {
      limit,
      total: totalAmount,
      remaining,
      exceeded,
      nearLimit,
      percentage,
    },
    requiresHighValueConfirmation,
    warnings,
  };
}

export async function addToCart(
  userId: string,
  dishId: string,
  quantity: number,
  expectedVersion?: number,
) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    throw new CommerceError(
      400,
      'invalid_quantity',
      'Quantity must be an integer between 1 and 20',
    );
  }

  const [user, catalogue] = await Promise.all([
    getUserProfile(userId),
    getCatalogue(),
  ]);

  let dish: any = null;
  if (catalogue) {
    const cachedDish = catalogue.dishById.get(dishId);
    const cachedRest = cachedDish
      ? catalogue.restaurantById.get(cachedDish.restaurant_id)
      : undefined;
    if (cachedDish && cachedRest) {
      dish = { ...cachedDish, restaurant: cachedRest };
    }
  }
  if (!dish) {
    dish = await prisma.dish.findUnique({
      where: { id: dishId },
      include: { restaurant: true },
    });
  }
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

  const violation = checkDishWithAiGuardrails(user, dish);
  if (violation) {
    throw new CommerceError(400, violation.code, violation.reason, {
      dish_id: dish.id,
      ...(violation.matched_allergens
        ? { matched_allergens: violation.matched_allergens }
        : {}),
    });
  }

  await runInTx(async (tx) => {
    let cart = await tx.cart.findUnique({
      where: { userId },
      include: { items: true },
    });
    if (!cart) {
      cart = await tx.cart.create({
        data: { userId },
        include: { items: true },
      });
    }

    if (
      cart.restaurant_id &&
      cart.restaurant_id !== dish.restaurant_id &&
      cart.items.length > 0
    ) {
      const currentRest = catalogue
        ? catalogue.restaurantById.get(cart.restaurant_id)
        : await tx.restaurant.findUnique({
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

    const existingItem = cart.items.find((i: any) => i.dish_id === dishId);
    const nextQty = (existingItem ? existingItem.quantity : 0) + quantity;
    if (nextQty > 20) {
      throw new CommerceError(
        400,
        'invalid_quantity',
        'Maximum quantity per dish is 20',
      );
    }

    await bumpCartVersion(tx, cart, expectedVersion, {
      restaurant_id: dish.restaurant_id,
    });

    if (existingItem) {
      await tx.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: nextQty },
      });
    } else {
      await tx.cartItem.create({
        data: {
          cartId: cart.id,
          dish_id: dishId,
          quantity,
        },
      });
    }
  });

  await invalidateConfirmations(userId);
  return getCart(userId, user);
}

export async function updateCartItemQuantity(
  userId: string,
  dishId: string,
  quantity: number,
  expectedVersion?: number,
) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 20) {
    throw new CommerceError(
      400,
      'invalid_quantity',
      'Quantity must be an integer between 0 and 20',
    );
  }

  const user = quantity > 0 ? await getUserProfile(userId) : null;

  await runInTx(async (tx) => {
    const cart = await tx.cart.findUnique({
      where: { userId },
      include: { items: true },
    });
    if (!cart) {
      throw new CommerceError(404, 'CART_NOT_FOUND', 'Cart not found');
    }

    const existing = cart.items.find((i: any) => i.dish_id === dishId);
    if (!existing) {
      throw new CommerceError(
        404,
        'ITEM_NOT_IN_CART',
        `Dish ${dishId} is not in your cart`,
      );
    }

    if (quantity > 0 && user) {
      const dish = await tx.dish.findUnique({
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
          `Restaurant ${dish.restaurant.name} is currently closed and cannot take orders`,
        );
      }
      const violation = checkDishWithAiGuardrails(user, dish);
      if (violation) {
        throw new CommerceError(400, violation.code, violation.reason, {
          dish_id: dish.id,
          ...(violation.matched_allergens
            ? { matched_allergens: violation.matched_allergens }
            : {}),
        });
      }
    }

    if (quantity <= 0) {
      const remaining = cart.items.filter((i: any) => i.dish_id !== dishId);
      await bumpCartVersion(
        tx,
        cart,
        expectedVersion,
        remaining.length === 0 ? { restaurant_id: null, couponCode: null } : {},
      );
      await tx.cartItem.delete({ where: { id: existing.id } });
    } else {
      await bumpCartVersion(tx, cart, expectedVersion);
      await tx.cartItem.update({
        where: { id: existing.id },
        data: { quantity },
      });
    }
  });

  await invalidateConfirmations(userId);
  return getCart(userId, user ?? undefined);
}

export async function removeFromCart(
  userId: string,
  dishId: string,
  expectedVersion?: number,
) {
  return updateCartItemQuantity(userId, dishId, 0, expectedVersion);
}

export async function clearCart(userId: string, expectedVersion?: number) {
  await runInTx(async (tx) => {
    const cart = await tx.cart.findUnique({ where: { userId } });
    if (cart) {
      await bumpCartVersion(tx, cart, expectedVersion, {
        restaurant_id: null,
        couponCode: null,
      });
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    }
  });
  await invalidateConfirmations(userId);
  return getCart(userId);
}

export async function applyCouponToCart(
  userId: string,
  couponCode: string,
  expectedVersion?: number,
) {
  const cart = await getCart(userId);
  if (!cart.restaurant || cart.items.length === 0) {
    throw new CommerceError(400, 'empty_cart', 'Your cart is empty');
  }
  const couponRes = await validateAndComputeCoupon(
    userId,
    cart.subtotalAmount,
    couponCode,
  );
  await runInTx(async (tx) => {
    const current = await tx.cart.findUnique({ where: { userId } });
    if (!current) throw new CommerceError(404, 'CART_NOT_FOUND', 'Cart not found');
    await bumpCartVersion(tx, current, expectedVersion, {
      couponCode: couponRes.couponCode,
    });
  });
  await invalidateConfirmations(userId);
  return getCart(userId);
}

export async function removeCouponFromCart(
  userId: string,
  expectedVersion?: number,
) {
  await runInTx(async (tx) => {
    const current = await tx.cart.findUnique({ where: { userId } });
    if (current) {
      await bumpCartVersion(tx, current, expectedVersion, {
        couponCode: null,
      });
    }
  });
  await invalidateConfirmations(userId);
  return getCart(userId);
}

export async function validateAndComputeCoupon(
  userId: string,
  subtotal: number,
  rawCode: string,
  db: Pick<typeof prisma, 'coupon' | 'couponRedemption'> = prisma,
) {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    throw new CommerceError(400, 'coupon_invalid', 'Coupon code cannot be empty');
  }

  const coupon = await db.coupon.findUnique({ where: { code } });
  if (!coupon || !coupon.isActive) {
    throw new CommerceError(400, 'coupon_invalid', `Coupon "${code}" is invalid or inactive`);
  }

  const now = new Date();
  if (now < coupon.validFrom || now > coupon.validUntil) {
    throw new CommerceError(400, 'coupon_expired', `Coupon "${code}" has expired`);
  }

  if (subtotal < coupon.minOrder) {
    throw new CommerceError(
      400,
      'coupon_min_order_not_met',
      `Coupon "${code}" requires a minimum order of ₹${coupon.minOrder} (current subtotal: ₹${subtotal})`,
      { minOrder: coupon.minOrder, subtotal },
    );
  }

  const usedCount = await db.couponRedemption.count({
    where: { couponId: coupon.id, userId },
  });
  if (usedCount >= coupon.perUserLimit) {
    throw new CommerceError(
      400,
      'coupon_already_used',
      `Coupon "${code}" has already been used up to its per-user limit (${coupon.perUserLimit})`,
    );
  }

  let discountAmount =
    coupon.type === 'percent'
      ? Math.floor((subtotal * coupon.value) / 100)
      : coupon.value;

  if (coupon.maxDiscount !== null && coupon.maxDiscount !== undefined) {
    discountAmount = Math.min(discountAmount, coupon.maxDiscount);
  }
  discountAmount = Math.max(0, Math.min(discountAmount, subtotal));

  return {
    coupon,
    couponCode: coupon.code,
    subtotalAmount: subtotal,
    discountAmount,
    finalTotal: subtotal - discountAmount,
  };
}

export async function listApplicableCoupons(userId: string, subtotal: number) {
  const now = new Date();
  const coupons = await prisma.coupon.findMany({
    where: {
      isActive: true,
      validFrom: { lte: now },
      validUntil: { gte: now },
      minOrder: { lte: subtotal },
    },
    orderBy: { value: 'desc' },
  });

  const applicable = [];
  for (const c of coupons) {
    const usedCount = await prisma.couponRedemption.count({
      where: { couponId: c.id, userId },
    });
    if (usedCount >= c.perUserLimit) continue;
    let estimatedDiscount =
      c.type === 'percent' ? Math.floor((subtotal * c.value) / 100) : c.value;
    if (c.maxDiscount !== null && c.maxDiscount !== undefined) {
      estimatedDiscount = Math.min(estimatedDiscount, c.maxDiscount);
    }
    estimatedDiscount = Math.max(0, Math.min(estimatedDiscount, subtotal));
    applicable.push({
      code: c.code,
      type: c.type,
      value: c.value,
      minOrder: c.minOrder,
      maxDiscount: c.maxDiscount,
      estimatedDiscount,
    });
  }
  return applicable;
}

export async function previewOrder(
  userId: string,
  maxBudget?: number,
  couponCode?: string,
) {
  const user = await getUserProfile(userId);
  const cart = await getCart(userId, user);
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

  // Allergen and diet checks are completely unaffected by coupons.
  const violations = checkCartWithAiGuardrails(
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

  const subtotalAmount = cart.subtotalAmount;
  let discountAmount = 0;
  let appliedCouponCode: string | null = null;
  let finalTotal = subtotalAmount;

  const effectiveCouponCode =
    couponCode !== undefined
      ? couponCode.trim() || undefined
      : (cart.couponCode ?? undefined);

  if (effectiveCouponCode) {
    const couponResult = await validateAndComputeCoupon(
      userId,
      subtotalAmount,
      effectiveCouponCode,
    );
    discountAmount = couponResult.discountAmount;
    appliedCouponCode = couponResult.couponCode;
    finalTotal = couponResult.finalTotal;
  }

  // Budget and the ₹2,000 high-value rule use finalTotal (the amount the user actually pays after discount).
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

  if (effectiveLimit !== null && finalTotal > effectiveLimit) {
    const candidates = await prisma.dish.findMany({
      where: {
        restaurant_id: cart.restaurant.id,
        price: { lte: effectiveLimit },
      },
      orderBy: { price: 'asc' },
    });
    const cheapestSwaps = candidates
      .filter((d) => checkDishWithAiGuardrails(user, d) === null)
      .slice(0, 3)
      .map((d) => ({ id: d.id, name: d.name, price: d.price }));

    throw new CommerceError(
      400,
      'budget_exceeded',
      `Cart total ₹${finalTotal} exceeds your budget limit of ₹${effectiveLimit}. Suggest cheaper swaps or ask the user.`,
      {
        total: finalTotal,
        limit: effectiveLimit,
        cheapest_swaps: cheapestSwaps,
      },
    );
  }

  const cartSnapshotHash = computeCartSnapshotHash(
    cart.restaurant_id,
    cart.items,
    finalTotal,
    appliedCouponCode,
  );
  const requiresHighValueConfirmation =
    finalTotal > HIGH_VALUE_ORDER_THRESHOLD;
  const expiresAt = new Date(Date.now() + 5 * 60_000);

  await invalidateConfirmations(userId);

  const confirmation = await prisma.orderConfirmation.create({
    data: {
      userId,
      cartSnapshotHash,
      subtotalAmount,
      discountAmount,
      couponCode: appliedCouponCode,
      totalAmount: finalTotal,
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
    subtotalAmount,
    discountAmount,
    coupon_code: appliedCouponCode,
    totalAmount: finalTotal,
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

  const [confirmation, user] = await Promise.all([
    prisma.orderConfirmation.findFirst({
      where: { id: confirmationId, userId },
    }),
    getUserProfile(userId),
  ]);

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

  const cart = await getCart(userId, user);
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

  const violations = checkCartWithAiGuardrails(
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

  const subtotalAmount = cart.subtotalAmount;
  let discountAmount = 0;
  let finalTotal = subtotalAmount;
  const appliedCouponCode = confirmation.couponCode ?? null;

  if (appliedCouponCode) {
    const couponCheck = await validateAndComputeCoupon(
      userId,
      subtotalAmount,
      appliedCouponCode,
    );
    discountAmount = couponCheck.discountAmount;
    finalTotal = couponCheck.finalTotal;
  }

  // ₹2,000 high-value confirmation check uses finalTotal (amount actually paid after discount).
  if (finalTotal > HIGH_VALUE_ORDER_THRESHOLD && highValueConfirmed !== true) {
    throw new CommerceError(
      400,
      'confirmation_required_high_value',
      `Order total (₹${finalTotal}) exceeds ₹${HIGH_VALUE_ORDER_THRESHOLD}. Explicit high_value_confirmed=true is required after a separate confirmation.`,
      { total: finalTotal, threshold: HIGH_VALUE_ORDER_THRESHOLD },
    );
  }

  const currentHash = computeCartSnapshotHash(
    cart.restaurant_id,
    cart.items,
    finalTotal,
    appliedCouponCode,
  );
  if (currentHash !== confirmation.cartSnapshotHash) {
    throw new CommerceError(
      400,
      'confirmation_invalid',
      'Your cart or coupon changed after preview_order; please preview the order again',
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

    let validatedCouponId: string | null = null;
    if (appliedCouponCode) {
      // Re-validate coupon and per-user redemption limit inside the same transaction
      const txCoupon = await validateAndComputeCoupon(
        userId,
        subtotalAmount,
        appliedCouponCode,
        tx,
      );
      validatedCouponId = txCoupon.coupon.id;
    }

    const created = await tx.order.create({
      data: {
        userId,
        restaurant_id: cart.restaurant!.id,
        subtotalAmount,
        discountAmount,
        couponCode: appliedCouponCode,
        totalAmount: finalTotal,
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

    if (validatedCouponId) {
      await tx.couponRedemption.create({
        data: {
          couponId: validatedCouponId,
          userId,
          orderId: created.id,
        },
      });
    }

    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    await tx.cart.update({
      where: { id: cart.id },
      data: { restaurant_id: null, couponCode: null },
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

export async function getUsualOrders(userId: string) {
  const orders = await prisma.order.findMany({
    where: { userId, cancelled: false },
    include: { items: true, restaurant: true },
    orderBy: { placedAt: 'desc' },
  });

  type UsualGroup = {
    order_id: string;
    restaurant_id: string;
    restaurant_name: string;
    items: Array<{ dish_id: string; name: string; price: number; quantity: number }>;
    totalAmount: number;
    lastOrderedAt: string;
    timesOrdered: number;
  };

  const groups = new Map<string, UsualGroup>();

  for (const o of orders) {
    const sigItems = o.items
      .map((i) => `${i.dish_id}:${i.quantity}`)
      .sort()
      .join('|');
    const key = `${o.restaurant_id}::${sigItems}`;
    const existing = groups.get(key);
    if (existing) {
      existing.timesOrdered += 1;
    } else {
      groups.set(key, {
        order_id: o.id,
        restaurant_id: o.restaurant_id,
        restaurant_name: sanitizeUntrustedText(o.restaurant?.name ?? o.restaurant_id),
        items: o.items.map((i) => ({
          dish_id: i.dish_id,
          name: sanitizeUntrustedText(i.name),
          price: i.price,
          quantity: i.quantity,
        })),
        totalAmount: o.totalAmount,
        lastOrderedAt: o.placedAt.toISOString(),
        timesOrdered: 1,
      });
    }
  }

  return Array.from(groups.values())
    .sort((a, b) => {
      if (b.timesOrdered !== a.timesOrdered) return b.timesOrdered - a.timesOrdered;
      return b.lastOrderedAt.localeCompare(a.lastOrderedAt);
    })
    .slice(0, 3);
}

export async function reorderFromPast(userId: string, orderId: string) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
    include: { items: true, restaurant: true },
  });
  if (!order) {
    throw new CommerceError(404, 'ORDER_NOT_FOUND', `Order ${orderId} not found`);
  }

  const user = await getUserProfile(userId);
  let latestCart = await getCart(userId);

  const added: Array<{ dish_id: string; name: string; quantity: number; price: number }> = [];
  const skipped: Array<{ dish_id: string; name: string; code: string; reason: string }> = [];

  const restaurant = await prisma.restaurant.findUnique({
    where: { id: order.restaurant_id },
  });
  if (!restaurant || !restaurant.is_open) {
    for (const item of order.items) {
      skipped.push({
        dish_id: item.dish_id,
        name: sanitizeUntrustedText(item.name),
        code: 'restaurant_closed',
        reason: `${sanitizeUntrustedText(restaurant?.name ?? order.restaurant?.name ?? order.restaurant_id)} is currently closed`,
      });
    }
    return { cart: latestCart, added, skipped };
  }

  if (
    latestCart.restaurant_id &&
    latestCart.restaurant_id !== order.restaurant_id &&
    latestCart.items.length > 0
  ) {
    for (const item of order.items) {
      skipped.push({
        dish_id: item.dish_id,
        name: sanitizeUntrustedText(item.name),
        code: 'different_restaurant_cart',
        reason: `Cart already has items from ${sanitizeUntrustedText(latestCart.restaurant?.name ?? latestCart.restaurant_id)}`,
      });
    }
    return { cart: latestCart, added, skipped };
  }

  let runningTotal = latestCart.totalAmount;

  for (const item of order.items) {
    const cleanName = sanitizeUntrustedText(item.name);
    const dish = await prisma.dish.findUnique({
      where: { id: item.dish_id },
      include: { restaurant: true },
    });
    if (!dish) {
      skipped.push({
        dish_id: item.dish_id,
        name: cleanName,
        code: 'DISH_NOT_FOUND',
        reason: `${cleanName} is no longer available`,
      });
      continue;
    }

    const violation = checkDishWithAiGuardrails(user, dish);
    if (violation) {
      skipped.push({
        dish_id: dish.id,
        name: sanitizeUntrustedText(dish.name),
        code: violation.code,
        reason: `${sanitizeUntrustedText(dish.name)} is now blocked: ${violation.reason}`,
      });
      continue;
    }

    const lineCost = dish.price * item.quantity;
    if (user.defaultBudget !== null && runningTotal + lineCost > user.defaultBudget) {
      skipped.push({
        dish_id: dish.id,
        name: sanitizeUntrustedText(dish.name),
        code: 'budget_exceeded',
        reason: `${sanitizeUntrustedText(dish.name)} (₹${lineCost}) exceeds your ₹${user.defaultBudget} budget`,
      });
      continue;
    }

    latestCart = await addToCart(userId, dish.id, item.quantity);
    runningTotal = latestCart.totalAmount;
    added.push({
      dish_id: dish.id,
      name: sanitizeUntrustedText(dish.name),
      quantity: item.quantity,
      price: dish.price,
    });
  }

  return { cart: latestCart, added, skipped };
}
