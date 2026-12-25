import { describe, it, expect, vi, beforeEach, afterAll, beforeAll } from 'vitest';
import http from 'http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { signUserToken } from '../src/lib/jwt';

const mockState = {
  users: new Map<string, any>(),
  restaurants: [
    {
      id: 'R001',
      name: 'Chaat Hub 1',
      city: 'Bengaluru',
      cuisine: 'South Indian',
      description: 'South Indian favourites',
      lat: 12.9716,
      lng: 77.5946,
      rating: 4.7,
      open_hours: '10:00-23:00',
      is_open: true,
      price_band: 2,
    },
  ],
  dishes: [
    {
      id: 'D0001',
      restaurant_id: 'R001',
      name: 'Mysore Masala Dosa',
      veg_type: 'veg',
      jain_friendly: false,
      spice_level: 4,
      allergens: [],
      price: 200,
      prep_minutes: 10,
      rating: 4.5,
    },
    {
      id: 'D0005',
      restaurant_id: 'R001',
      name: 'Idli Sambar',
      veg_type: 'veg',
      jain_friendly: true,
      spice_level: 2,
      allergens: [],
      price: 150,
      prep_minutes: 15,
      rating: 4.2,
    },
  ],
  carts: new Map<string, any>(),
  cartItems: [] as any[],
  confirmations: new Map<string, any>(),
  orders: new Map<string, any>(),
  idSeq: 1,
};

vi.mock('../src/lib/prisma', () => {
  const client: any = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    user: {
      findUnique: vi.fn(async ({ where }: any) => mockState.users.get(where.id) ?? null),
    },
    restaurant: {
      findMany: vi.fn(async () =>
        mockState.restaurants.map((r) => ({
          ...r,
          dishes: mockState.dishes.filter((d) => d.restaurant_id === r.id),
        })),
      ),
      findUnique: vi.fn(async ({ where }: any) =>
        mockState.restaurants.find((r) => r.id === where.id) ?? null,
      ),
    },
    dish: {
      findMany: vi.fn(async ({ where }: any) =>
        mockState.dishes.filter((d) => d.restaurant_id === where.restaurant_id),
      ),
      findUnique: vi.fn(async ({ where }: any) => {
        const d = mockState.dishes.find((x) => x.id === where.id);
        if (!d) return null;
        return {
          ...d,
          restaurant: mockState.restaurants.find((r) => r.id === d.restaurant_id),
        };
      }),
    },
    cart: {
      findUnique: vi.fn(async ({ where }: any) => {
        const c = mockState.carts.get(where.userId);
        if (!c) return null;
        return {
          ...c,
          restaurant: c.restaurant_id
            ? mockState.restaurants.find((r) => r.id === c.restaurant_id) ?? null
            : null,
          items: mockState.cartItems
            .filter((i) => i.cartId === c.id)
            .map((i) => ({ ...i, dish: mockState.dishes.find((d) => d.id === i.dish_id) })),
        };
      }),
      create: vi.fn(async ({ data }: any) => {
        const c = { id: `cart_${mockState.idSeq++}`, userId: data.userId, restaurant_id: null };
        mockState.carts.set(data.userId, c);
        return { ...c, restaurant: null, items: [] };
      }),
      update: vi.fn(async ({ where, data }: any) => {
        for (const c of mockState.carts.values()) {
          if (c.id === where.id) {
            Object.assign(c, data);
            return c;
          }
        }
        return null;
      }),
    },
    cartItem: {
      create: vi.fn(async ({ data }: any) => {
        const item = { id: `ci_${mockState.idSeq++}`, ...data };
        mockState.cartItems.push(item);
        return item;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const item = mockState.cartItems.find((i) => i.id === where.id);
        if (item) Object.assign(item, data);
        return item;
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        mockState.cartItems = mockState.cartItems.filter((i) => i.cartId !== where.cartId);
      }),
    },
    orderConfirmation: {
      create: vi.fn(async ({ data }: any) => {
        const c = { id: `conf_${mockState.idSeq++}`, ...data, createdAt: new Date() };
        mockState.confirmations.set(c.id, c);
        return c;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        const c = mockState.confirmations.get(where.id);
        if (!c || c.userId !== where.userId) return null;
        return c;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const c = mockState.confirmations.get(where.id);
        if (c) Object.assign(c, data);
        return c;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const c of mockState.confirmations.values()) {
          const idMatch = where.id ? c.id === where.id : true;
          if (idMatch && c.userId === where.userId && c.used === where.used) {
            Object.assign(c, data);
            count++;
          }
        }
        return { count };
      }),
    },
    order: {
      create: vi.fn(async ({ data }: any) => {
        const order = {
          id: `ord_${mockState.idSeq++}`,
          userId: data.userId,
          restaurant_id: data.restaurant_id,
          totalAmount: data.totalAmount,
          etaMinutes: data.etaMinutes,
          cancelled: false,
          placedAt: new Date(),
          items: data.items.create,
          restaurant: mockState.restaurants.find((r) => r.id === data.restaurant_id),
        };
        mockState.orders.set(order.id, order);
        return order;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        const o = mockState.orders.get(where.id);
        if (!o || o.userId !== where.userId) return null;
        return o;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const o = mockState.orders.get(where.id);
        Object.assign(o, data);
        return o;
      }),
    },
    $transaction: vi.fn(async (fn: any) => fn(client)),
  };
  return { prisma: client };
});

import { createApp } from '../src/app';

describe('Phase 3: MCP Server (/mcp) with Streamable HTTP & Confirmation Contract', () => {
  let server: http.Server;
  let baseUrl: string;
  const token = signUserToken('u_mcp_1');
  const otherToken = signUserToken('u_mcp_2');

  beforeAll(async () => {
    const app = createApp();
    server = app.listen(0);
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}/mcp`;
  });

  afterAll(async () => {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    mockState.users.clear();
    mockState.carts.clear();
    mockState.cartItems = [];
    mockState.confirmations.clear();
    mockState.orders.clear();
    mockState.users.set('u_mcp_1', {
      id: 'u_mcp_1',
      city: 'Bengaluru',
      lat: 12.9716,
      lng: 77.5946,
      diet: 'veg',
      allergens: [],
    });
    mockState.users.set('u_mcp_2', {
      id: 'u_mcp_2',
      city: 'Bengaluru',
      lat: 12.9716,
      lng: 77.5946,
      diet: 'veg',
      allergens: [],
    });
  });

  async function createClient(bearer: string) {
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(baseUrl), {
      requestInit: {
        headers: { Authorization: `Bearer ${bearer}` },
      },
    });
    await client.connect(transport);
    return { client, transport };
  }

  it('lists all 8 required MCP tools', async () => {
    const { client, transport } = await createClient(token);
    const result = await client.listTools();
    const names = result.tools.map((t) => t.name).sort();
    expect(names).toEqual([
      'add_to_cart',
      'apply_coupon',
      'cancel_order',
      'clear_cart',
      'get_menu',
      'get_suggestions',
      'get_usual_orders',
      'place_order',
      'preview_order',
      'remove_coupon',
      'remove_from_cart',
      'reorder_from_past',
      'search_restaurants',
      'track_order',
      'update_cart_item',
      'view_cart',
    ]);
    await transport.close();
  });

  it('enforces single-use confirmation_id tied to user and exact cart, and invalidates on cart change', async () => {
    const { client, transport } = await createClient(token);
    const { client: otherClient, transport: otherTransport } = await createClient(otherToken);

    // 1. Add item
    await client.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0001', quantity: 1 } });

    // 2. Preview -> get confirmation_id
    const previewRes: any = await client.callTool({ name: 'preview_order', arguments: {} });
    const confId1 = previewRes.structuredContent.confirmation_id;
    expect(confId1).toBeTruthy();

    // 3. Another user cannot use confId1
    const otherPlace: any = await otherClient.callTool({
      name: 'place_order',
      arguments: { confirmation_id: confId1 },
    });
    expect(otherPlace.isError).toBe(true);

    // 4. Changing cart invalidates confId1
    await client.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0005', quantity: 1 } });
    const stalePlace: any = await client.callTool({
      name: 'place_order',
      arguments: { confirmation_id: confId1 },
    });
    expect(stalePlace.isError).toBe(true);

    // 5. Fresh preview -> place_order succeeds once, fails on second use (single-use)
    const previewRes2: any = await client.callTool({ name: 'preview_order', arguments: {} });
    const confId2 = previewRes2.structuredContent.confirmation_id;

    const placeRes: any = await client.callTool({
      name: 'place_order',
      arguments: { confirmation_id: confId2 },
    });
    expect(placeRes.isError).toBeFalsy();
    const orderId = placeRes.structuredContent.order.id;
    expect(placeRes.structuredContent.order.status).toBe('PLACED');

    const reuseRes: any = await client.callTool({
      name: 'place_order',
      arguments: { confirmation_id: confId2 },
    });
    expect(reuseRes.isError).toBe(true);

    // 6. Track & Cancel
    const trackRes: any = await client.callTool({
      name: 'track_order',
      arguments: { order_id: orderId },
    });
    expect(trackRes.structuredContent.order.id).toBe(orderId);

    const cancelRes: any = await client.callTool({
      name: 'cancel_order',
      arguments: { order_id: orderId },
    });
    expect(cancelRes.structuredContent.order.status).toBe('CANCELLED');

    await transport.close();
    await otherTransport.close();
  });
});
