import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import http from 'node:http';
import { AddressInfo } from 'node:net';

const state = vi.hoisted(() => ({
  users: new Map<string, any>(),
  restaurants: new Map<string, any>(),
  dishes: new Map<string, any>(),
  carts: new Map<string, any>(),
  confirmations: new Map<string, any>(),
  orders: new Map<string, any>(),
  coupons: new Map<string, any>(),
  redemptions: [] as Array<{ id: string; couponId: string; userId: string; orderId: string | null }>,
  itemSeq: 1,
  confSeq: 1,
}));

vi.mock('../src/lib/prisma', () => {
  const txObj: any = {
    orderConfirmation: {
      create: vi.fn(async ({ data }: any) => {
        const c = { id: `conf_${state.confSeq++}`, ...data, createdAt: new Date() };
        state.confirmations.set(c.id, c);
        return c;
      }),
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
      findFirst: vi.fn(async ({ where }: any) => {
        for (const c of state.confirmations.values()) {
          if (c.id === where.id && c.userId === where.userId) return c;
        }
        return null;
      }),
    },
    coupon: {
      findUnique: vi.fn(async ({ where }: any) => state.coupons.get(where.code) ?? null),
      findMany: vi.fn(async () => Array.from(state.coupons.values())),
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
    restaurant: {
      findUnique: vi.fn(async ({ where }: any) => state.restaurants.get(where.id) ?? null),
      findMany: vi.fn(async () => Array.from(state.restaurants.values())),
    },
    dish: {
      findUnique: vi.fn(async ({ where, include }: any) => {
        const d = state.dishes.get(where.id);
        if (!d) return null;
        return include?.restaurant ? { ...d, restaurant: state.restaurants.get(d.restaurant_id) } : d;
      }),
      findMany: vi.fn(async ({ where }: any) =>
        Array.from(state.dishes.values()).filter(
          (d) =>
            (!where?.restaurant_id || d.restaurant_id === where.restaurant_id) &&
            (!where?.price?.lte || d.price <= where.price.lte),
        ),
      ),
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
        const c = {
          id: `cart_${data.userId}`,
          userId: data.userId,
          restaurant_id: null,
          couponCode: null,
          version: 1,
          items: [],
        };
        state.carts.set(data.userId, c);
        return { ...c, restaurant: null, items: [] };
      }),
      update: vi.fn(async ({ where, data }: any) => {
        for (const c of state.carts.values()) {
          if (c.id === where.id) Object.assign(c, data);
        }
        return null;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const c of state.carts.values()) {
          if (c.id === where.id && (where.version === undefined || c.version === where.version)) {
            const { version: vOp, ...rest } = data;
            Object.assign(c, rest);
            if (vOp?.increment) c.version += vOp.increment;
            count++;
          }
        }
        return { count };
      }),
    },
    cartItem: {
      create: vi.fn(async ({ data }: any) => {
        for (const c of state.carts.values()) {
          if (c.id === data.cartId) {
            const item = { id: `ci_${state.itemSeq++}`, ...data };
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
            Object.assign(item, data);
            return item;
          }
        }
        return null;
      }),
      delete: vi.fn(async ({ where }: any) => {
        for (const c of state.carts.values()) {
          c.items = c.items.filter((i: any) => i.id !== where.id);
        }
        return null;
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        for (const c of state.carts.values()) {
          if (c.id === where.cartId) c.items = [];
        }
        return { count: 1 };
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
  };

  return {
    prisma: {
      ...txObj,
      $transaction: vi.fn(async (fn: any) => fn(txObj)),
      user: {
        findUnique: vi.fn(async ({ where }: any) => state.users.get(where.id) ?? null),
      },
    },
  };
});

import { createApp } from '../src/app';
import { signUserToken } from '../src/lib/jwt';

const app = createApp();

function parseMcpResult(res: any) {
  if (res.structuredContent) return res.structuredContent;
  const txt = res.content?.[0]?.text;
  return txt ? JSON.parse(txt) : res;
}

describe('Single-source-of-truth Cart & Concurrency Suite', () => {
  let server: http.Server;
  let baseUrl: string;
  let tokenA: string;
  let tokenB: string;

  beforeEach(async () => {
    state.users.clear();
    state.restaurants.clear();
    state.dishes.clear();
    state.carts.clear();
    state.confirmations.clear();
    state.orders.clear();
    state.coupons.clear();
    state.redemptions = [];

    state.users.set('u_a', {
      id: 'u_a',
      email: 'a@example.com',
      city: 'Bengaluru',
      lat: 12.9716,
      lng: 77.5946,
      diet: 'veg',
      allergens: ['peanut'],
      defaultBudget: 500,
    });
    state.users.set('u_b', {
      id: 'u_b',
      email: 'b@example.com',
      city: 'Bengaluru',
      lat: 12.9716,
      lng: 77.5946,
      diet: 'nonveg',
      allergens: [],
      defaultBudget: null,
    });

    state.restaurants.set('R1', {
      id: 'R1',
      name: 'Green Bowl',
      city: 'Bengaluru',
      cuisine: 'North Indian',
      description: 'Fresh veg bowls',
      lat: 12.975,
      lng: 77.6,
      rating: 4.5,
      open_hours: '09:00-23:00',
      is_open: true,
      price_band: 2,
    });
    state.restaurants.set('R2', {
      id: 'R2',
      name: 'Spice Route',
      city: 'Bengaluru',
      cuisine: 'South Indian',
      description: 'Dosai & idli',
      lat: 12.98,
      lng: 77.61,
      rating: 4.4,
      open_hours: '08:00-22:00',
      is_open: true,
      price_band: 1,
    });
    state.restaurants.set('R_CLOSED', {
      id: 'R_CLOSED',
      name: 'Night Owl',
      city: 'Bengaluru',
      cuisine: 'Chinese',
      description: 'Closed now',
      lat: 12.97,
      lng: 77.59,
      rating: 4.0,
      open_hours: '23:00-04:00',
      is_open: false,
      price_band: 2,
    });

    state.dishes.set('D_SAFE', {
      id: 'D_SAFE',
      restaurant_id: 'R1',
      name: 'Paneer Tikka',
      veg_type: 'veg',
      jain_friendly: false,
      spice_level: 2,
      allergens: ['dairy'],
      price: 200,
      prep_minutes: 15,
      rating: 4.5,
    });
    state.dishes.set('D_PEANUT', {
      id: 'D_PEANUT',
      restaurant_id: 'R1',
      name: 'Peanut Masala',
      veg_type: 'veg',
      jain_friendly: true,
      spice_level: 2,
      allergens: ['peanut'],
      price: 120,
      prep_minutes: 10,
      rating: 4.2,
    });
    state.dishes.set('D_MEAT', {
      id: 'D_MEAT',
      restaurant_id: 'R1',
      name: 'Chicken Curry',
      veg_type: 'nonveg',
      jain_friendly: false,
      spice_level: 3,
      allergens: [],
      price: 280,
      prep_minutes: 20,
      rating: 4.6,
    });
    state.dishes.set('D_R2', {
      id: 'D_R2',
      restaurant_id: 'R2',
      name: 'Masala Dosa',
      veg_type: 'veg',
      jain_friendly: false,
      spice_level: 1,
      allergens: [],
      price: 140,
      prep_minutes: 12,
      rating: 4.6,
    });
    state.dishes.set('D_CLOSED', {
      id: 'D_CLOSED',
      restaurant_id: 'R_CLOSED',
      name: 'Veg Noodles',
      veg_type: 'veg',
      jain_friendly: false,
      spice_level: 2,
      allergens: [],
      price: 180,
      prep_minutes: 15,
      rating: 4.1,
    });

    state.coupons.set('SAVE50', {
      id: 'c1',
      code: 'SAVE50',
      type: 'flat',
      value: 50,
      minOrder: 250,
      maxDiscount: 50,
      validFrom: new Date(Date.now() - 86400000),
      validUntil: new Date(Date.now() + 86400000),
      isActive: true,
      perUserLimit: 2,
    });

    tokenA = signUserToken('u_a');
    tokenB = signUserToken('u_b');
  });

  async function withMcp(token: string, fn: (client: Client) => Promise<void>) {
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as AddressInfo).port;
    baseUrl = `http://127.0.0.1:${port}/mcp`;
    const transport = new StreamableHTTPClientTransport(new URL(baseUrl), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    });
    const client = new Client({ name: 'cart-test', version: '1.0.0' });
    await client.connect(transport);
    try {
      await fn(client);
    } finally {
      await transport.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  it('supports add, set quantity, quantity 0 removes, >20 rejected, remove, clear, and user isolation', async () => {
    await withMcp(tokenA, async (client) => {
      const addRes = await client.callTool({
        name: 'add_to_cart',
        arguments: { dish_id: 'D_SAFE', quantity: 1 },
      });
      expect(addRes.isError).toBeFalsy();
      const cart1 = parseMcpResult(addRes).cart;
      expect(cart1.items[0].quantity).toBe(1);
      expect(cart1.subtotalAmount).toBe(200);
      expect(cart1.version).toBe(2);

      // Update quantity to 3 via REST (shares same server layer)
      const patchRes = await request(app)
        .patch('/api/cart/items/D_SAFE')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ quantity: 3 });
      expect(patchRes.status).toBe(200);
      expect(patchRes.body.cart.items[0].quantity).toBe(3);
      expect(patchRes.body.cart.subtotalAmount).toBe(600);
      expect(patchRes.body.cart.budgetStatus.exceeded).toBe(true);

      // Reject > 20 via REST
      const overRes = await request(app)
        .patch('/api/cart/items/D_SAFE')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ quantity: 21 });
      expect(overRes.status).toBe(400);

      // User B's cart is untouched
      const cartB = await request(app)
        .get('/api/cart')
        .set('Authorization', `Bearer ${tokenB}`);
      expect(cartB.body.cart.items).toHaveLength(0);

      // Quantity 0 removes item & clears restaurant
      const zeroRes = await client.callTool({
        name: 'update_cart_item',
        arguments: { dish_id: 'D_SAFE', quantity: 0 },
      });
      expect(zeroRes.isError).toBeFalsy();
      const cartZero = parseMcpResult(zeroRes).cart;
      expect(cartZero.items).toHaveLength(0);
      expect(cartZero.restaurant_id).toBeNull();

      // Add again, then remove_from_cart, then add & clear_cart
      await client.callTool({
        name: 'add_to_cart',
        arguments: { dish_id: 'D_SAFE', quantity: 2 },
      });
      const remRes = await client.callTool({
        name: 'remove_from_cart',
        arguments: { dish_id: 'D_SAFE' },
      });
      expect(parseMcpResult(remRes).cart.items).toHaveLength(0);

      await client.callTool({
        name: 'add_to_cart',
        arguments: { dish_id: 'D_SAFE', quantity: 1 },
      });
      const clrRes = await client.callTool({ name: 'clear_cart', arguments: {} });
      expect(parseMcpResult(clrRes).cart.items).toHaveLength(0);
    });
  });

  it('rejects blocked dishes, closed restaurants, different restaurants, and detects concurrent version conflicts', async () => {
    // Allergen & diet blocked
    const peanutRes = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ dish_id: 'D_PEANUT', quantity: 1 });
    expect(peanutRes.status).toBe(400);
    expect(peanutRes.body.code).toBe('allergen_blocked');

    const meatRes = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ dish_id: 'D_MEAT', quantity: 1 });
    expect(meatRes.status).toBe(400);
    expect(meatRes.body.code).toBe('diet_violation');

    // Closed restaurant
    const closedRes = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ dish_id: 'D_CLOSED', quantity: 1 });
    expect(closedRes.status).toBe(400);
    expect(closedRes.body.code).toBe('restaurant_closed');

    // Add valid item
    const add1 = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ dish_id: 'D_SAFE', quantity: 1 });
    expect(add1.status).toBe(201);
    const v2 = add1.body.cart.version;

    // Different restaurant rejected
    const diffRes = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ dish_id: 'D_R2', quantity: 1 });
    expect(diffRes.status).toBe(409);
    expect(diffRes.body.code).toBe('different_restaurant_cart');

    // Concurrent update with stale expected_version fails with 409 cart_conflict
    const okUpdate = await request(app)
      .patch('/api/cart/items/D_SAFE')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ quantity: 2, expected_version: v2 });
    expect(okUpdate.status).toBe(200);

    const staleUpdate = await request(app)
      .patch('/api/cart/items/D_SAFE')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ quantity: 3, expected_version: v2 });
    expect(staleUpdate.status).toBe(409);
    expect(staleUpdate.body.code).toBe('cart_conflict');

    // Closed restaurant during quantity update also rejected
    state.restaurants.get('R1').is_open = false;
    const closedUpdate = await request(app)
      .patch('/api/cart/items/D_SAFE')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ quantity: 3 });
    expect(closedUpdate.status).toBe(400);
    expect(closedUpdate.body.code).toBe('restaurant_closed');
  });

  it('invalidates confirmation_id after every cart or coupon change', async () => {
    await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ dish_id: 'D_SAFE', quantity: 2 }); // 400 (within 500 budget)

    const p1 = await request(app)
      .post('/api/orders/preview')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({});
    expect(p1.status).toBe(200);
    const conf1 = p1.body.preview.confirmation_id;

    // Apply coupon -> invalidates conf1
    const cRes = await request(app)
      .post('/api/cart/coupon')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ coupon_code: 'SAVE50' });
    expect(cRes.status).toBe(200);
    expect(cRes.body.cart.discountAmount).toBe(50);
    expect(cRes.body.cart.totalAmount).toBe(350);

    const o1 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ confirmation_id: conf1 });
    expect(o1.status).toBe(400);
    expect(o1.body.code).toBe('confirmation_invalid');

    // Preview again with coupon -> update qty -> invalidates conf2
    const p2 = await request(app)
      .post('/api/orders/preview')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({});
    const conf2 = p2.body.preview.confirmation_id;

    await request(app)
      .patch('/api/cart/items/D_SAFE')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ quantity: 1 }); // drops below minOrder 250 -> coupon auto-removed too!

    const o2 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ confirmation_id: conf2 });
    expect(o2.status).toBe(400);
    expect(o2.body.code).toBe('confirmation_invalid');
  });
});
