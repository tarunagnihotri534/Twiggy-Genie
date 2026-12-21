import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import fs from 'fs';
import path from 'path';
import { RestaurantSchema, DishSchema } from '@twiggy/shared';
import { signUserToken, verifyUserToken } from '../src/lib/jwt';

// Mock Prisma for deterministic offline unit tests
const mockUsers = new Map<string, any>();
let idCounter = 1;

vi.mock('../src/lib/prisma', () => ({
  prisma: {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    user: {
      findUnique: vi.fn(async ({ where }: any) => {
        if (where.email) {
          for (const u of mockUsers.values()) {
            if (u.email === where.email) return u;
          }
          return null;
        }
        if (where.id) {
          return mockUsers.get(where.id) ?? null;
        }
        return null;
      }),
      create: vi.fn(async ({ data }: any) => {
        const id = `user_${idCounter++}`;
        const user = {
          id,
          email: data.email,
          passwordHash: data.passwordHash,
          address: data.address ?? '',
          city: data.city,
          lat: data.lat ?? null,
          lng: data.lng ?? null,
          diet: data.diet,
          allergens: data.allergens ?? [],
          defaultBudget: data.defaultBudget ?? null,
          createdAt: new Date(),
        };
        mockUsers.set(id, user);
        return user;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const existing = mockUsers.get(where.id);
        if (!existing) throw new Error('Not found');
        const updated = { ...existing, ...data };
        mockUsers.set(where.id, updated);
        return updated;
      }),
    },
  },
}));

import { createApp } from '../src/app';

describe('Phase 1: Dataset, Auth & Eval Token', () => {
  const app = createApp();

  beforeEach(() => {
    mockUsers.clear();
    idCounter = 1;
  });

  it('validates all 120 restaurants and 3,000 dishes against dataset schemas', () => {
    const dataDir = path.resolve(__dirname, '../../../data');
    const restaurants = JSON.parse(
      fs.readFileSync(path.join(dataDir, 'restaurants.json'), 'utf-8'),
    );
    const dishes = JSON.parse(
      fs.readFileSync(path.join(dataDir, 'dishes.json'), 'utf-8'),
    );

    expect(restaurants).toHaveLength(120);
    expect(dishes).toHaveLength(3000);

    for (const r of restaurants) {
      expect(() => RestaurantSchema.parse(r)).not.toThrow();
    }
    for (const d of dishes) {
      expect(() => DishSchema.parse(d)).not.toThrow();
    }
  });

  it('signs and verifies JWT bearer tokens and rejects invalid tokens', () => {
    const token = signUserToken('user_abc');
    const payload = verifyUserToken(token);
    expect(payload.userId).toBe('user_abc');
    expect(() => verifyUserToken(token + 'tampered')).toThrow();
  });

  it('signs up, hashes password, logs in, and enforces per-user profile access', async () => {
    const signupRes = await request(app)
      .post('/api/auth/signup')
      .send({
        email: 'ada@example.com',
        password: 'supersecretpassword',
        address: 'Indiranagar 100ft Rd',
        city: 'Bengaluru',
        diet: 'veg',
        allergens: ['Peanut'],
        defaultBudget: 500,
      });

    expect(signupRes.status).toBe(201);
    expect(signupRes.body.token).toBeTruthy();
    expect(signupRes.body.user.passwordHash).toBeUndefined();
    expect(signupRes.body.user.allergens).toEqual(['peanut']);

    const storedUser = [...mockUsers.values()][0];
    expect(storedUser.passwordHash).not.toBe('supersecretpassword');

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ada@example.com', password: 'supersecretpassword' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.token).toBeTruthy();

    const unauthRes = await request(app).get('/api/auth/me');
    expect(unauthRes.status).toBe(401);

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('ada@example.com');

    const patchRes = await request(app)
      .patch('/api/auth/profile')
      .set('Authorization', `Bearer ${loginRes.body.token}`)
      .send({ diet: 'jain', allergens: ['dairy', 'peanut'] });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.user.diet).toBe('jain');
    expect(patchRes.body.user.allergens).toEqual(['dairy', 'peanut']);
  });

  it('creates a fresh user and bearer token via POST /api/eval/token', async () => {
    const res = await request(app)
      .post('/api/eval/token')
      .send({
        diet: 'jain',
        allergens: ['gluten'],
        city: 'Mumbai',
        budget: 450,
      });

    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe('string');

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${res.body.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.city).toBe('Mumbai');
    expect(meRes.body.user.diet).toBe('jain');
    expect(meRes.body.user.allergens).toEqual(['gluten']);
    expect(meRes.body.user.defaultBudget).toBe(450);
  });

  it('returns ok on GET /health', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});
