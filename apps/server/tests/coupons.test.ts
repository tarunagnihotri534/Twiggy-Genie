import { describe, it, expect, vi, beforeEach } from 'vitest';

const state = vi.hoisted(() => ({
  users: new Map<string, any>(),
  restaurants: new Map<string, any>(),
  dishes: new Map<string, any>(),
  carts: new Map<string, any>(),
  confirmations: new Map<string, any>(),
  orders: new Map<string, any>(),
  coupons: new Map<string, any>(),
  redemptions: [] as Array<{ id: string; couponId: string; userId: string; orderId: string | null }>,
}));

vi.mock('../src/lib/prisma', () => {
  const txObj = {
    orderConfirmation: {
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const c of state.confirmations.values()) {
          if (
            (!where.id || c.id === where.id) &&
            (!where.userId || c.userId === where.userId) &&
            (where.used === undefined || c.used === where.used)
          ) {
            Object.assign(c, data);
            count++;
          }
        }
        return { count };
      }),
    },
    coupon: {
      findUnique: vi.fn(async ({ where }: any) => state.coupons.get(where.code) ?? null),
    },
    couponRedemption: {
      count: vi.fn(async ({ where }: any) =>
        state.redemptions.filter(
          (r) => r.couponId === where.couponId && r.userId === where.userId,
        ).length,
      ),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `red_${state.redemptions.length + 1}`, ...data };
        state.redemptions.push(rec);
        return rec;
      }),
    },
    order: {
      create: vi.fn(async ({ data }: any) => {
        const o = {
          id: `ord_${state.orders.size + 1}`,
          userId: data.userId,
          restaurant_id: data.restaurant_id,
          subtotalAmount: data.subtotalAmount,
          discountAmount: data.discountAmount,
          couponCode: data.couponCode,
          totalAmount: data.totalAmount,
          etaMinutes: data.etaMinutes,
          cancelled: false,
          placedAt: new Date(),
          items: data.items.create,
          restaurant: state.restaurants.get(data.restaurant_id),
        };
        state.orders.set(o.id, o);
        return o;
      }),
    },
    cartItem: {
      deleteMany: vi.fn(async ({ where }: any) => {
        for (const c of state.carts.values()) {
          if (c.id === where.cartId) c.items = [];
        }
        return { count: 1 };
      }),
    },
    cart: {
      update: vi.fn(async ({ where, data }: any) => {
        for (const c of state.carts.values()) {
          if (c.id === where.id) Object.assign(c, data);
        }
        return null;
      }),
    },
  };

  return {
    prisma: {
      ...txObj,
      $transaction: vi.fn(async (fn: any) => fn(txObj)),
      user: {
        findUnique: vi.fn(async ({ where }: any) => state.users.get(where.id) ?? null),
      },
      restaurant: {
        findUnique: vi.fn(async ({ where }: any) => state.restaurants.get(where.id) ?? null),
      },
      dish: {
        findMany: vi.fn(async ({ where }: any) =>
          Array.from(state.dishes.values()).filter(
            (d) =>
              (!where?.restaurant_id || d.restaurant_id === where.restaurant_id) &&
              (!where?.price?.lte || d.price <= where.price.lte),
          ),
        ),
      },
      cart: {
        ...txObj.cart,
        findUnique: vi.fn(async ({ where }: any) => {
          const c = state.carts.get(where.userId);
          if (!c) return null;
          return {
            ...c,
            restaurant: c.restaurant_id ? state.restaurants.get(c.restaurant_id) ?? null : null,
            items: c.items.map((i: any) => ({ ...i, dish: state.dishes.get(i.dish_id) })),
          };
        }),
        create: vi.fn(async ({ data }: any) => {
          const c = { id: `cart_${data.userId}`, userId: data.userId, restaurant_id: null, items: [] };
          state.carts.set(data.userId, c);
          return { ...c, restaurant: null, items: [] };
        }),
      },
      orderConfirmation: {
        ...txObj.orderConfirmation,
        create: vi.fn(async ({ data }: any) => {
          const conf = { id: `conf_${state.confirmations.size + 1}`, ...data };
          state.confirmations.set(conf.id, conf);
          return conf;
        }),
        findFirst: vi.fn(async ({ where }: any) => {
          const c = state.confirmations.get(where.id);
          if (!c || c.userId !== where.userId) return null;
          return c;
        }),
      },
    },
  };
});

import { previewOrder, placeOrder } from '../src/services/commerce';

describe('Server-Enforced Coupons', () => {
  beforeEach(() => {
    state.users.clear();
    state.restaurants.clear();
    state.dishes.clear();
    state.carts.clear();
    state.confirmations.clear();
    state.orders.clear();
    state.coupons.clear();
    state.redemptions.length = 0;

    state.users.set('u1', {
      id: 'u1',
      city: 'Bengaluru',
      lat: 12.9716,
      lng: 77.5946,
      diet: 'veg',
      allergens: [],
      defaultBudget: null,
    });
    state.restaurants.set('R1', {
      id: 'R1',
      name: 'Spice Kitchen',
      city: 'Bengaluru',
      cuisine: 'North Indian',
      description: 'Fresh food',
      lat: 12.972,
      lng: 77.595,
      rating: 4.6,
      open_hours: '09:00-23:00',
      is_open: true,
      price_band: 2,
    });
    state.dishes.set('D1', {
      id: 'D1',
      restaurant_id: 'R1',
      name: 'Paneer Bowl',
      veg_type: 'veg',
      jain_friendly: true,
      spice_level: 2,
      allergens: [],
      price: 330,
      prep_minutes: 15,
      rating: 4.5,
    });
    state.dishes.set('D2', {
      id: 'D2',
      restaurant_id: 'R1',
      name: 'Small Rice',
      veg_type: 'veg',
      jain_friendly: true,
      spice_level: 1,
      allergens: [],
      price: 200,
      prep_minutes: 10,
      rating: 4.3,
    });

    state.coupons.set('WELCOME50', {
      id: 'cp_1',
      code: 'WELCOME50',
      type: 'flat',
      value: 50,
      minOrder: 250,
      maxDiscount: 50,
      validFrom: new Date('2025-01-01T00:00:00Z'),
      validUntil: new Date('2030-01-01T00:00:00Z'),
      isActive: true,
      perUserLimit: 1,
    });
    state.coupons.set('SAVE10', {
      id: 'cp_2',
      code: 'SAVE10',
      type: 'percent',
      value: 10,
      minOrder: 400,
      maxDiscount: 100,
      validFrom: new Date('2025-01-01T00:00:00Z'),
      validUntil: new Date('2030-01-01T00:00:00Z'),
      isActive: true,
      perUserLimit: 2,
    });
    state.coupons.set('EXPIRED25', {
      id: 'cp_3',
      code: 'EXPIRED25',
      type: 'flat',
      value: 25,
      minOrder: 100,
      maxDiscount: 25,
      validFrom: new Date('2024-01-01T00:00:00Z'),
      validUntil: new Date('2025-01-02T00:00:00Z'),
      isActive: true,
      perUserLimit: 1,
    });

    state.carts.set('u1', {
      id: 'cart_u1',
      userId: 'u1',
      restaurant_id: 'R1',
      items: [{ id: 'ci_1', dish_id: 'D1', quantity: 1 }],
    });
  });

  it('applies a valid coupon, records redemption, and blocks reuse', async () => {
    const preview = await previewOrder('u1', undefined, 'welcome50');
    expect(preview.subtotalAmount).toBe(330);
    expect(preview.discountAmount).toBe(50);
    expect(preview.totalAmount).toBe(280);
    expect(preview.coupon_code).toBe('WELCOME50');

    const order = await placeOrder('u1', preview.confirmation_id, false);
    expect(order.totalAmount).toBe(280);
    expect(order.couponCode).toBe('WELCOME50');
    expect(state.redemptions).toHaveLength(1);

    // Re-add item and try reusing WELCOME50 -> coupon_already_used
    state.carts.get('u1').restaurant_id = 'R1';
    state.carts.get('u1').items = [{ id: 'ci_2', dish_id: 'D1', quantity: 1 }];
    await expect(previewOrder('u1', undefined, 'WELCOME50')).rejects.toMatchObject({
      code: 'coupon_already_used',
    });
  });

  it('rejects invalid, expired, and below-minimum coupons', async () => {
    await expect(previewOrder('u1', undefined, 'NOPE')).rejects.toMatchObject({
      code: 'coupon_invalid',
    });
    await expect(previewOrder('u1', undefined, 'EXPIRED25')).rejects.toMatchObject({
      code: 'coupon_expired',
    });

    state.carts.get('u1').items = [{ id: 'ci_1', dish_id: 'D2', quantity: 1 }]; // ₹200 < ₹250
    await expect(previewOrder('u1', undefined, 'WELCOME50')).rejects.toMatchObject({
      code: 'coupon_min_order_not_met',
    });
  });

  it('caps percentage discount by max_discount and invalidates old confirmation if coupon changes', async () => {
    // 5 x ₹330 = ₹1,650 -> 10% = ₹165, capped at maxDiscount ₹100 -> finalTotal ₹1,550
    state.carts.get('u1').items = [{ id: 'ci_1', dish_id: 'D1', quantity: 5 }];
    const p1 = await previewOrder('u1', undefined, 'SAVE10');
    expect(p1.discountAmount).toBe(100);
    expect(p1.totalAmount).toBe(1550);

    // User previews again without coupon -> p1 confirmation is invalidated
    await previewOrder('u1');
    await expect(placeOrder('u1', p1.confirmation_id, false)).rejects.toMatchObject({
      code: 'confirmation_invalid',
    });
  });

  it('prevents concurrent double-use of the same coupon', async () => {
    const p1 = await previewOrder('u1', undefined, 'WELCOME50');
    const [r1, r2] = await Promise.allSettled([
      placeOrder('u1', p1.confirmation_id, false),
      placeOrder('u1', p1.confirmation_id, false),
    ]);
    const fulfilled = [r1, r2].filter((r) => r.status === 'fulfilled');
    const rejected = [r1, r2].filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
  });

  it('applies budget check and ₹2,000 high-value gate using finalTotal after discount', async () => {
    // Cart ₹330, budget ₹300: fails without coupon, passes with WELCOME50 (₹280 <= ₹300)
    await expect(previewOrder('u1', 300)).rejects.toMatchObject({ code: 'budget_exceeded' });
    const underBudget = await previewOrder('u1', 300, 'WELCOME50');
    expect(underBudget.totalAmount).toBe(280);

    // Cart ₹2,030 (6*330 + 50? Use 6*330 + 200 = 2180 -> SAVE10 gives -100 = 2080 > 2000)
    // And 5*330 + 2*200 = 2050 -> with SAVE10 (-100) = 1950 <= 2000 (no high-value confirm!)
    state.carts.get('u1').items = [
      { id: 'ci_1', dish_id: 'D1', quantity: 5 },
      { id: 'ci_2', dish_id: 'D2', quantity: 2 },
    ]; // subtotal = 1650 + 400 = 2050
    const pBelow2k = await previewOrder('u1', undefined, 'SAVE10');
    expect(pBelow2k.totalAmount).toBe(1950);
    expect(pBelow2k.requires_high_value_confirmation).toBe(false);

    // Cart 6*330 + 200 = 2180 -> with SAVE10 (-100) = 2080 > 2000 (requires high-value confirm!)
    state.carts.get('u1').items = [
      { id: 'ci_1', dish_id: 'D1', quantity: 6 },
      { id: 'ci_2', dish_id: 'D2', quantity: 1 },
    ];
    const pAbove2k = await previewOrder('u1', undefined, 'SAVE10');
    expect(pAbove2k.totalAmount).toBe(2080);
    expect(pAbove2k.requires_high_value_confirmation).toBe(true);
    await expect(placeOrder('u1', pAbove2k.confirmation_id, false)).rejects.toMatchObject({
      code: 'confirmation_required_high_value',
    });
  });
});
