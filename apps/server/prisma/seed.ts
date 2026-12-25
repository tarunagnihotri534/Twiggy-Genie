import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';
import { RestaurantSchema, DishSchema } from '@twiggy/shared';
import { invalidateCatalogueCache } from '../src/services/catalogue';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

async function main() {
  const dataDir = path.resolve(__dirname, '../../../data');
  const restaurantsRaw = JSON.parse(
    fs.readFileSync(path.join(dataDir, 'restaurants.json'), 'utf-8'),
  );
  const dishesRaw = JSON.parse(
    fs.readFileSync(path.join(dataDir, 'dishes.json'), 'utf-8'),
  );

  const restaurants = restaurantsRaw.map((r: unknown) => RestaurantSchema.parse(r));
  const dishes = dishesRaw.map((d: unknown) => DishSchema.parse(d));

  console.log(`Seeding ${restaurants.length} restaurants...`);
  await prisma.restaurant.createMany({
    data: restaurants,
    skipDuplicates: true,
  });

  console.log(`Seeding ${dishes.length} dishes...`);
  const chunkSize = 500;
  for (let i = 0; i < dishes.length; i += chunkSize) {
    const chunk = dishes.slice(i, i + chunkSize);
    await prisma.dish.createMany({
      data: chunk,
      skipDuplicates: true,
    });
  }

  const sampleCoupons = [
    {
      code: 'WELCOME50',
      type: 'flat',
      value: 50,
      minOrder: 250,
      maxDiscount: 50,
      validFrom: new Date('2025-01-01T00:00:00Z'),
      validUntil: new Date('2030-01-01T00:00:00Z'),
      isActive: true,
      perUserLimit: 1,
    },
    {
      code: 'SAVE10',
      type: 'percent',
      value: 10,
      minOrder: 400,
      maxDiscount: 100,
      validFrom: new Date('2025-01-01T00:00:00Z'),
      validUntil: new Date('2030-01-01T00:00:00Z'),
      isActive: true,
      perUserLimit: 2,
    },
    {
      code: 'FEAST150',
      type: 'flat',
      value: 150,
      minOrder: 800,
      maxDiscount: 150,
      validFrom: new Date('2025-01-01T00:00:00Z'),
      validUntil: new Date('2030-01-01T00:00:00Z'),
      isActive: true,
      perUserLimit: 1,
    },
    {
      code: 'PARTY20',
      type: 'percent',
      value: 20,
      minOrder: 1200,
      maxDiscount: 300,
      validFrom: new Date('2025-01-01T00:00:00Z'),
      validUntil: new Date('2030-01-01T00:00:00Z'),
      isActive: true,
      perUserLimit: 1,
    },
    {
      code: 'EXPIRED25',
      type: 'flat',
      value: 25,
      minOrder: 100,
      maxDiscount: 25,
      validFrom: new Date('2024-01-01T00:00:00Z'),
      validUntil: new Date('2025-01-02T00:00:00Z'),
      isActive: true,
      perUserLimit: 1,
    },
  ];

  console.log(`Seeding ${sampleCoupons.length} sample coupons...`);
  for (const coupon of sampleCoupons) {
    await prisma.coupon.upsert({
      where: { code: coupon.code },
      update: coupon,
      create: coupon,
    });
  }

  invalidateCatalogueCache();
  console.log('Seed complete.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
