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
