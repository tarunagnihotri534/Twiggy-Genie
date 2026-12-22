import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { calculateDeliveryEta } from '../src/services/eta';
import { calculateOrderStatus } from '../src/services/orderStatus';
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
    {
      id: 'R099',
      name: 'Closed Bistro',
      city: 'Bengaluru',
      cuisine: 'Chinese',
      description: 'Closed right now',
      lat: 12.98,
      lng: 77.6,
      rating: 4.5,
      open_hours: '10:00-23:00',
      is_open: false,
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
      id: 'D0991',
      restaurant_id: 'R099',
      name: 'Veg Noodles',
      veg_type: 'veg',
      jain_friendly: false,
      spice_level: 2,
      allergens: ['gluten'],
      price: 180,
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
      findMany: vi.fn(async ({ where }: any) => {
        return mockState.restaurants
          .filter((r) => {
            if (where?.city?.equals && r.city.toLowerCase() !== where.city.equals.toLowerCase()) return false;
            if (where?.cuisine?.equals && r.cuisine.toLowerCase() !== where.cuisine.equals.toLowerCase()) return false;
            if (where?.rating?.gte !== undefined && r.rating < where.rating.gte) return false;
            if (where?.is_open !== undefined && r.is_open !== where.is_open) return false;
            return true;
          })
          .map((r) => ({
            ...r,
            dishes: mockState.dishes.filter((d) => d.restaurant_id === r.id),
          }));
      }),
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
      delete: vi.fn(async ({ where }: any) => {
        mockState.cartItems = mockState.cartItems.filter((i) => i.id !== where.id);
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
      findMany: vi.fn(async ({ where }: any) =>
        [...mockState.orders.values()].filter((o) => o.userId === where.userId),
      ),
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

describe('Phase 2: Commerce API, ETA & Order Lifecycle', () => {
  const app = createApp();
  const userToken = signUserToken('u_1');
  const otherToken = signUserToken('u_2');

  beforeEach(() => {
    mockState.users.clear();
    mockState.carts.clear();
    mockState.cartItems = [];
    mockState.confirmations.clear();
    mockState.orders.clear();
    mockState.users.set('u_1', {
      id: 'u_1',
      city: 'Bengaluru',
      lat: 12.9716,
      lng: 77.5946,
    });
    mockState.users.set('u_2', {
      id: 'u_2',
      city: 'Bengaluru',
      lat: 12.9716,
      lng: 77.5946,
    });
  });

  it('calculates delivery ETA from prep_minutes + distance travel time', () => {
    const sameSpot = calculateDeliveryEta(15, 12.9716, 77.5946, 12.9716, 77.5946);
    expect(sameSpot).toBe(20); // 15 prep + 5 min minimum travel

    const farther = calculateDeliveryEta(15, 12.9716, 77.5946, 13.05, 77.65);
    expect(farther).toBeGreaterThan(sameSpot);
  });

  it('computes order lifecycle status from elapsed time', () => {
    const placedAt = new Date('2026-12-21T12:00:00Z');
    const eta = 30;
    expect(calculateOrderStatus(placedAt, eta, false, new Date('2026-12-21T12:00:20Z'))).toBe('PLACED');
    expect(calculateOrderStatus(placedAt, eta, false, new Date('2026-12-21T12:02:00Z'))).toBe('ACCEPTED');
    expect(calculateOrderStatus(placedAt, eta, false, new Date('2026-12-21T12:10:00Z'))).toBe('PREPARING');
    expect(calculateOrderStatus(placedAt, eta, false, new Date('2026-12-21T12:25:00Z'))).toBe('OUT_FOR_DELIVERY');
    expect(calculateOrderStatus(placedAt, eta, false, new Date('2026-12-21T12:35:00Z'))).toBe('DELIVERED');
    expect(calculateOrderStatus(placedAt, eta, true, new Date('2026-12-21T12:02:00Z'))).toBe('CANCELLED');
  });

  it('searches restaurants with filters and returns ETA', async () => {
    const res = await request(app)
      .get('/api/restaurants?cuisine=South%20Indian&veg=true&minRating=4.5&maxEtaMinutes=30')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.restaurants).toHaveLength(1);
    expect(res.body.restaurants[0].id).toBe('R001');
    expect(res.body.restaurants[0].estimated_eta_minutes).toBe(15);
  });

  it('rejects adding items from a closed restaurant', async () => {
    const res = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ dish_id: 'D0991', quantity: 1 });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('restaurant_closed');
  });

  it('supports cart add/update, order placement, tracking, cancellation, and per-user isolation', async () => {
    const addRes = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ dish_id: 'D0001', quantity: 2 });
    expect(addRes.status).toBe(201);
    expect(addRes.body.cart.totalAmount).toBe(400);

    const previewRes = await request(app)
      .post('/api/orders/preview')
      .set('Authorization', `Bearer ${userToken}`);
    expect(previewRes.status).toBe(200);
    const confirmationId = previewRes.body.preview.confirmation_id;

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ confirmation_id: confirmationId });
    expect(orderRes.status).toBe(201);
    expect(orderRes.body.order.status).toBe('PLACED');
    const orderId = orderRes.body.order.id;

    // Another user cannot track u_1's order
    const otherTrack = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(otherTrack.status).toBe(404);

    // Cancel order
    const cancelRes = await request(app)
      .post(`/api/orders/${orderId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.order.status).toBe('CANCELLED');
  });
});
