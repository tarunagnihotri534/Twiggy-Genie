import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import http from 'http';
import jwt from 'jsonwebtoken';
import { signUserToken } from '../src/lib/jwt';

const state = vi.hoisted(() => ({
  users: new Map<string, any>(),
  restaurants: new Map<string, any>(),
  dishes: new Map<string, any>(),
  carts: new Map<string, any>(),
  orders: new Map<string, any>(),
}));

vi.mock('../src/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(async ({ where }: any) => state.users.get(where.id) ?? null),
    },
    restaurant: {
      findMany: vi.fn(async ({ where }: any) => {
        const list = Array.from(state.restaurants.values()).filter((r) => {
          if (where?.city?.equals && r.city.toLowerCase() !== where.city.equals.toLowerCase()) {
            return false;
          }
          return true;
        });
        return list.map((r) => ({
          ...r,
          dishes: Array.from(state.dishes.values()).filter((d) => d.restaurant_id === r.id),
        }));
      }),
      findUnique: vi.fn(async ({ where }: any) => state.restaurants.get(where.id) ?? null),
    },
    dish: {
      findMany: vi.fn(async ({ where }: any) =>
        Array.from(state.dishes.values()).filter(
          (d) => !where?.restaurant_id || d.restaurant_id === where.restaurant_id,
        ),
      ),
      findUnique: vi.fn(async ({ where, include }: any) => {
        const d = state.dishes.get(where.id);
        if (!d) return null;
        return include?.restaurant
          ? { ...d, restaurant: state.restaurants.get(d.restaurant_id) }
          : d;
      }),
    },
    cart: {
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
      update: vi.fn(async ({ where, data }: any) => {
        for (const c of state.carts.values()) {
          if (c.id === where.id) {
            if ('restaurant_id' in data) c.restaurant_id = data.restaurant_id;
            return c;
          }
        }
        return null;
      }),
    },
    cartItem: {
      create: vi.fn(async ({ data }: any) => {
        for (const c of state.carts.values()) {
          if (c.id === data.cartId) {
            const item = { id: `ci_${Date.now()}`, ...data };
            c.items.push(item);
            return item;
          }
        }
        return null;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        for (const c of state.carts.values()) {
          const item = c.items.find((i: any) => i.id === where.id);
          if (item) {
            item.quantity = data.quantity;
            return item;
          }
        }
        return null;
      }),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        for (const c of state.carts.values()) {
          if (c.id === where.cartId_dish_id.cartId) {
            const existing = c.items.find((i: any) => i.dish_id === where.cartId_dish_id.dish_id);
            if (existing) {
              existing.quantity = update.quantity?.increment
                ? existing.quantity + update.quantity.increment
                : update.quantity;
              return existing;
            }
            const item = { id: `ci_${Date.now()}`, ...create };
            c.items.push(item);
            return item;
          }
        }
        return null;
      }),
    },
    orderConfirmation: {
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
    order: {
      findMany: vi.fn(async ({ where }: any) =>
        Array.from(state.orders.values())
          .filter((o) => o.userId === where.userId && (where.cancelled === undefined || o.cancelled === where.cancelled))
          .sort((a, b) => b.placedAt.getTime() - a.placedAt.getTime())
          .map((o) => ({ ...o, restaurant: state.restaurants.get(o.restaurant_id) })),
      ),
      findFirst: vi.fn(async ({ where }: any) => {
        const o = state.orders.get(where.id);
        if (!o || (where.userId && o.userId !== where.userId)) return null;
        return { ...o, restaurant: state.restaurants.get(o.restaurant_id) };
      }),
    },
  },
}));

import { createApp } from '../src/app';
import {
  getUsualOrders,
  reorderFromPast,
  searchRestaurantsWithSummary,
  getRestaurantMenu,
  addToCart,
} from '../src/services/commerce';

describe('Features 1-3: Preference Memory, SSE Stream & Hidden Summary', () => {
  const app = createApp();

  beforeEach(() => {
    state.users.clear();
    state.restaurants.clear();
    state.dishes.clear();
    state.carts.clear();
    state.orders.clear();

    state.users.set('u1', {
      id: 'u1',
      city: 'Bengaluru',
      lat: 12.9716,
      lng: 77.5946,
      diet: 'veg',
      allergens: [],
      defaultBudget: 500,
    });
    state.users.set('u2', {
      id: 'u2',
      city: 'Bengaluru',
      lat: 12.9716,
      lng: 77.5946,
      diet: 'jain',
      allergens: ['peanut'],
      defaultBudget: 150,
    });

    state.restaurants.set('R1', {
      id: 'R1',
      name: 'Spice Garden',
      city: 'Bengaluru',
      cuisine: 'North Indian',
      description: 'Fresh curries',
      lat: 12.972,
      lng: 77.595,
      rating: 4.6,
      open_hours: '10:00-23:00',
      is_open: true,
      price_band: 2,
    });
    state.restaurants.set('R2', {
      id: 'R2',
      name: 'Dosa Corner',
      city: 'Bengaluru',
      cuisine: 'South Indian',
      description: 'Hot dosas',
      lat: 12.972,
      lng: 77.595,
      rating: 4.5,
      open_hours: '08:00-22:00',
      is_open: true,
      price_band: 1,
    });

    state.dishes.set('D1', {
      id: 'D1',
      restaurant_id: 'R1',
      name: 'Kadai Paneer',
      veg_type: 'veg',
      jain_friendly: false,
      spice_level: 3,
      allergens: ['dairy'],
      price: 240,
      prep_minutes: 15,
      rating: 4.7,
    });
    state.dishes.set('D2', {
      id: 'D2',
      restaurant_id: 'R1',
      name: 'Peanut Masala',
      veg_type: 'veg',
      jain_friendly: true,
      spice_level: 2,
      allergens: ['peanut'],
      price: 120,
      prep_minutes: 10,
      rating: 4.4,
    });
    state.dishes.set('D3', {
      id: 'D3',
      restaurant_id: 'R1',
      name: 'Jain Dal Tadka',
      veg_type: 'veg',
      jain_friendly: true,
      spice_level: 1,
      allergens: [],
      price: 140,
      prep_minutes: 12,
      rating: 4.6,
    });
    state.dishes.set('D4', {
      id: 'D4',
      restaurant_id: 'R2',
      name: 'Plain Dosa',
      veg_type: 'veg',
      jain_friendly: true,
      spice_level: 1,
      allergens: [],
      price: 110,
      prep_minutes: 10,
      rating: 4.5,
    });

    state.orders.set('O1', {
      id: 'O1',
      userId: 'u1',
      restaurant_id: 'R1',
      totalAmount: 240,
      etaMinutes: 20,
      cancelled: false,
      placedAt: new Date(Date.now() - 3600_000),
      items: [{ dish_id: 'D1', name: 'Kadai Paneer', price: 240, quantity: 1 }],
    });
    state.orders.set('O2', {
      id: 'O2',
      userId: 'u1',
      restaurant_id: 'R1',
      totalAmount: 240,
      etaMinutes: 20,
      cancelled: false,
      placedAt: new Date(Date.now() - 1800_000),
      items: [{ dish_id: 'D1', name: 'Kadai Paneer', price: 240, quantity: 1 }],
    });
    state.orders.set('O_CANCELLED', {
      id: 'O_CANCELLED',
      userId: 'u1',
      restaurant_id: 'R2',
      totalAmount: 110,
      etaMinutes: 15,
      cancelled: true,
      placedAt: new Date(Date.now() - 600_000),
      items: [{ dish_id: 'D4', name: 'Plain Dosa', price: 110, quantity: 1 }],
    });
  });

  it('Feature 1: get_usual_orders excludes cancelled orders and ranks frequent repeats', async () => {
    const usual = await getUsualOrders('u1');
    expect(usual).toHaveLength(1);
    expect(usual[0].timesOrdered).toBe(2);
    expect(usual[0].restaurant_id).toBe('R1');
  });

  it('Feature 1: reorder_from_past enforces ownership, allergen changes, removed dishes, closed restaurants, and different-restaurant cart', async () => {
    // Another user's order -> ORDER_NOT_FOUND
    await expect(reorderFromPast('u2', 'O1')).rejects.toMatchObject({ code: 'ORDER_NOT_FOUND' });

    // User adds dairy allergen -> Kadai Paneer skipped
    state.users.get('u1').allergens = ['dairy'];
    const blockedRes = await reorderFromPast('u1', 'O1');
    expect(blockedRes.added).toHaveLength(0);
    expect(blockedRes.skipped[0].code).toBe('allergen_blocked');

    // Dish removed -> DISH_NOT_FOUND
    state.users.get('u1').allergens = [];
    state.dishes.delete('D1');
    const missingRes = await reorderFromPast('u1', 'O1');
    expect(missingRes.skipped[0].code).toBe('DISH_NOT_FOUND');

    // Restaurant closed -> restaurant_closed
    state.restaurants.get('R1').is_open = false;
    const closedRes = await reorderFromPast('u1', 'O1');
    expect(closedRes.skipped[0].code).toBe('restaurant_closed');

    // Different restaurant in cart -> different_restaurant_cart
    state.restaurants.get('R1').is_open = true;
    await addToCart('u1', 'D4', 1); // R2 in cart
    const diffRes = await reorderFromPast('u1', 'O1'); // R1 order
    expect(diffRes.added).toHaveLength(0);
    expect(diffRes.skipped[0].code).toBe('different_restaurant_cart');
  });

  it('Feature 2: SSE stream requires valid non-expired owner stream_token and closes at DELIVERED', async () => {
    const u1Token = signUserToken('u1');
    const u2Token = signUserToken('u2');

    // Another user cannot mint a stream token for u1's order
    const otherTokenRes = await request(app)
      .post('/api/orders/O1/stream-token')
      .set('Authorization', `Bearer ${u2Token}`);
    expect(otherTokenRes.status).toBe(404);

    // Expired stream token rejected with 401
    const expired = jwt.sign(
      { userId: 'u1', orderId: 'O1', purpose: 'order_stream' },
      'dev-only-insecure-secret-change-me',
      { expiresIn: -10 },
    );
    const expRes = await request(app).get(`/api/orders/O1/stream?stream_token=${expired}`);
    expect(expRes.status).toBe(401);

    // Owner gets stream token and receives DELIVERED status then stream closes
    const tokRes = await request(app)
      .post('/api/orders/O1/stream-token')
      .set('Authorization', `Bearer ${u1Token}`);
    expect(tokRes.status).toBe(200);
    const streamToken = tokRes.body.streamToken;

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as any).port;
    const sseRes = await fetch(
      `http://127.0.0.1:${port}/api/orders/O1/stream?stream_token=${encodeURIComponent(streamToken)}`,
    );
    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get('content-type')).toContain('text/event-stream');
    const bodyText = await sseRes.text();
    expect(bodyText).toContain('event: status');
    expect(bodyText).toContain('"status":"DELIVERED"');
    server.close();
  });

  it('Feature 3: hidden_summary counts allergen, diet, and over-budget dishes accurately and hidden dishes stay blocked', async () => {
    const searchRes = await searchRestaurantsWithSummary('u2', { city: 'Bengaluru' });
    expect(searchRes.hidden_summary.total_hidden).toBe(2); // D1 (not Jain) + D2 (peanut)
    expect(searchRes.hidden_summary.by_reason.some((r) => r.reason === 'allergen' && r.count === 1)).toBe(true);
    expect(searchRes.hidden_summary.by_reason.some((r) => r.reason === 'diet' && r.count === 1)).toBe(true);

    const menuRes = await getRestaurantMenu('u2', 'R1', {});
    expect(menuRes.hidden_summary.total_hidden).toBe(2);

    // Hidden dish still cannot be added to cart
    await expect(addToCart('u2', 'D2', 1)).rejects.toMatchObject({ code: 'allergen_blocked' });
    await expect(addToCart('u2', 'D1', 1)).rejects.toMatchObject({ code: 'diet_violation' });
  });
});
