import { describe, it, expect, vi, beforeEach } from 'vitest';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const state = vi.hoisted(() => ({
  users: new Map<string, any>(),
  restaurants: new Map<string, any>(),
  dishes: new Map<string, any>(),
  carts: new Map<string, any>(),
  confirmations: new Map<string, any>(),
  orders: new Map<string, any>(),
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
    coupon: { findUnique: vi.fn(async () => null), findMany: vi.fn(async () => []) },
    couponRedemption: { count: vi.fn(async () => 0), create: vi.fn(async () => ({})) },
    restaurant: {
      findUnique: vi.fn(async ({ where }: any) => state.restaurants.get(where.id) ?? null),
      findMany: vi.fn(async ({ include }: any) =>
        Array.from(state.restaurants.values()).map((r) => ({
          ...r,
          ...(include?.dishes
            ? { dishes: Array.from(state.dishes.values()).filter((d) => d.restaurant_id === r.id) }
            : {}),
        })),
      ),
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
        const c = { id: `cart_${data.userId}`, userId: data.userId, restaurant_id: null, couponCode: null, version: 1, items: [] };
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
          items: data.items.create.map((it: any, idx: number) => ({ id: `oi_${idx}`, orderId: `ord_${state.orders.size + 1}`, ...it })),
          restaurant: state.restaurants.get(data.restaurant_id),
        };
        state.orders.set(o.id, o);
        return o;
      }),
      findMany: vi.fn(async ({ where }: any) =>
        Array.from(state.orders.values()).filter((o) => o.userId === where.userId),
      ),
      findFirst: vi.fn(async ({ where }: any) => {
        const o = state.orders.get(where.id);
        return o && o.userId === where.userId ? o : null;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const o = state.orders.get(where.id);
        if (o) Object.assign(o, data);
        return o;
      }),
    },
  };

  return {
    prisma: {
      ...txObj,
      $transaction: vi.fn(async (fn: any) => fn(txObj)),
      user: { findUnique: vi.fn(async ({ where }: any) => state.users.get(where.id) ?? null) },
    },
  };
});

import { createApp } from '../src/app';
import { signUserToken } from '../src/lib/jwt';

const app = createApp();

describe('MCP Schema Guard (Zero Extra Properties in structuredContent)', () => {
  beforeEach(() => {
    state.users.clear();
    state.restaurants.clear();
    state.dishes.clear();
    state.carts.clear();
    state.confirmations.clear();
    state.orders.clear();

    state.users.set('u_schema', {
      id: 'u_schema',
      email: 'schema@example.com',
      city: 'Bengaluru',
      lat: 12.9716,
      lng: 77.5946,
      diet: 'veg',
      allergens: [],
      defaultBudget: 1000,
    });

    // Include extra DB columns (lat, lng, price_band) to catch outputSchema leaks
    state.restaurants.set('R007', {
      id: 'R007',
      name: 'Dosa Junction 7',
      city: 'Bengaluru',
      cuisine: 'South Indian',
      description: 'Fresh dosa',
      lat: 12.975,
      lng: 77.6,
      rating: 4.5,
      open_hours: '08:00-23:00',
      is_open: true,
      price_band: 2,
    });

    state.dishes.set('D1', {
      id: 'D1',
      restaurant_id: 'R007',
      name: 'Masala Dosa',
      veg_type: 'veg',
      jain_friendly: false,
      spice_level: 2,
      allergens: [],
      price: 140,
      prep_minutes: 12,
      rating: 4.6,
    });
  });

  it('validates every MCP tool structuredContent strictly against its declared outputSchema', async () => {
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as AddressInfo).port;
    const token = signUserToken('u_schema');
    const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    });
    const client = new Client({ name: 'schema-guard', version: '1.0.0' });
    await client.connect(transport);

    try {
      // Calling listTools() activates strict client-side AJV outputSchema validation on callTool()
      const listed = await client.listTools();
      expect(listed.tools.length).toBeGreaterThanOrEqual(8);

      await client.callTool({ name: 'search_restaurants', arguments: { city: 'Bengaluru' } });
      await client.callTool({ name: 'get_menu', arguments: { restaurant_id: 'R007' } });
      await client.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D1', quantity: 1 } });
      await client.callTool({ name: 'view_cart', arguments: {} });
      await client.callTool({ name: 'update_cart_item', arguments: { dish_id: 'D1', quantity: 2 } });
      const prev: any = await client.callTool({ name: 'preview_order', arguments: {} });
      const placed: any = await client.callTool({
        name: 'place_order',
        arguments: { confirmation_id: prev.structuredContent.confirmation_id },
      });
      const orderId = placed.structuredContent.order.id;
      await client.callTool({ name: 'track_order', arguments: { order_id: orderId } });
      await client.callTool({ name: 'get_usual_orders', arguments: {} });
      await client.callTool({ name: 'reorder_from_past', arguments: { order_id: orderId } });
      await client.callTool({ name: 'remove_from_cart', arguments: { dish_id: 'D1' } });
      await client.callTool({ name: 'clear_cart', arguments: {} });
      await client.callTool({ name: 'cancel_order', arguments: { order_id: orderId } });
    } finally {
      await transport.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
