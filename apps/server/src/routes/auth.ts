import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import {
  SignupSchema,
  LoginSchema,
  UpdateProfileSchema,
  EvalTokenSchema,
  CITY_COORDINATES,
} from '@twiggy/shared';
import { prisma } from '../lib/prisma';
import { signUserToken } from '../lib/jwt';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';

export const authRouter = Router();

function sanitizeUser(user: {
  id: string;
  email: string;
  address: string;
  city: string;
  lat: number | null;
  lng: number | null;
  diet: string;
  allergens: string[];
  defaultBudget: number | null;
  createdAt: Date;
}) {
  return {
    id: user.id,
    email: user.email,
    address: user.address,
    city: user.city,
    lat: user.lat,
    lng: user.lng,
    diet: user.diet,
    allergens: user.allergens,
    defaultBudget: user.defaultBudget,
    createdAt: user.createdAt,
  };
}

function resolveCoordinates(city: string, lat?: number | null, lng?: number | null) {
  if (typeof lat === 'number' && typeof lng === 'number') {
    return { lat, lng };
  }
  const fallback = CITY_COORDINATES[city];
  return fallback ?? { lat: null, lng: null };
}

authRouter.post('/auth/signup', async (req, res) => {
  const parsed = SignupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid signup payload', details: parsed.error.flatten() });
    return;
  }

  const { email, password, address, city, lat, lng, diet, allergens, defaultBudget } = parsed.data;
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ error: 'Email already registered' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const coords = resolveCoordinates(city, lat, lng);

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      address,
      city,
      lat: coords.lat,
      lng: coords.lng,
      diet,
      allergens: allergens.map((a) => a.toLowerCase().trim()),
      defaultBudget: defaultBudget ?? null,
      cart: { create: {} },
    },
  });

  const token = signUserToken(user.id);
  res.status(201).json({ token, user: sanitizeUser(user) });
});

authRouter.post('/auth/login', async (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid login payload', details: parsed.error.flatten() });
    return;
  }

  const { email, password } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const token = signUserToken(user.id);
  res.json({ token, user: sanitizeUser(user) });
});

authRouter.get('/auth/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.userId! } });
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({ user: sanitizeUser(user) });
});

authRouter.patch('/auth/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = UpdateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile payload', details: parsed.error.flatten() });
    return;
  }

  const data = parsed.data;
  const coords =
    data.city && data.lat === undefined && data.lng === undefined
      ? resolveCoordinates(data.city)
      : { lat: data.lat, lng: data.lng };

  const updated = await prisma.user.update({
    where: { id: req.userId! },
    data: {
      ...(data.address !== undefined ? { address: data.address } : {}),
      ...(data.city !== undefined ? { city: data.city } : {}),
      ...(coords.lat !== undefined ? { lat: coords.lat } : {}),
      ...(coords.lng !== undefined ? { lng: coords.lng } : {}),
      ...(data.diet !== undefined ? { diet: data.diet } : {}),
      ...(data.allergens !== undefined
        ? { allergens: data.allergens.map((a) => a.toLowerCase().trim()) }
        : {}),
      ...(data.defaultBudget !== undefined ? { defaultBudget: data.defaultBudget } : {}),
    },
  });

  res.json({ user: sanitizeUser(updated) });
});

authRouter.post('/eval/token', async (req, res) => {
  const parsed = EvalTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid eval token payload', details: parsed.error.flatten() });
    return;
  }

  const { diet, allergens, city, budget } = parsed.data;
  const coords = resolveCoordinates(city);
  const randomId = crypto.randomBytes(6).toString('hex');
  const passwordHash = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 4);

  const user = await prisma.user.create({
    data: {
      email: `eval-${randomId}@twiggy.local`,
      passwordHash,
      address: `${city} Center`,
      city,
      lat: coords.lat,
      lng: coords.lng,
      diet,
      allergens: allergens.map((a) => a.toLowerCase().trim()),
      defaultBudget: budget ?? null,
      cart: { create: {} },
    },
  });

  const token = signUserToken(user.id);
  res.status(201).json({ token });
});
