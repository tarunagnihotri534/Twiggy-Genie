import { prisma } from '../lib/prisma';

export interface CachedRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

export interface CachedDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

interface CatalogueData {
  restaurants: CachedRestaurant[];
  restaurantById: Map<string, CachedRestaurant>;
  dishesByRestaurant: Map<string, CachedDish[]>;
  dishById: Map<string, CachedDish>;
  loadedAt: number;
}

let cache: CatalogueData | null = null;
let inflight: Promise<CatalogueData> | null = null;

export function invalidateCatalogueCache(): void {
  cache = null;
}

export async function getCatalogue(): Promise<CatalogueData | null> {
  // In Vitest unit tests, let mocked Prisma respond directly per test
  if (process.env.VITEST) {
    return null;
  }
  if (cache) {
    return cache;
  }
  if (inflight) {
    return inflight;
  }

  inflight = (async () => {
    const t0 = Date.now();
    const [restaurants, dishes] = await Promise.all([
      prisma.restaurant.findMany({ orderBy: { rating: 'desc' } }),
      prisma.dish.findMany({ orderBy: [{ rating: 'desc' }, { price: 'asc' }] }),
    ]);

    const restaurantById = new Map<string, CachedRestaurant>();
    const dishesByRestaurant = new Map<string, CachedDish[]>();
    const dishById = new Map<string, CachedDish>();

    for (const r of restaurants) {
      restaurantById.set(r.id, r);
      dishesByRestaurant.set(r.id, []);
    }
    for (const d of dishes) {
      dishById.set(d.id, d);
      const list = dishesByRestaurant.get(d.restaurant_id);
      if (list) list.push(d);
    }

    cache = {
      restaurants,
      restaurantById,
      dishesByRestaurant,
      dishById,
      loadedAt: Date.now(),
    };
    console.log(
      JSON.stringify({
        event: 'catalogue_cached',
        restaurants: restaurants.length,
        dishes: dishes.length,
        loadMs: Date.now() - t0,
      }),
    );
    inflight = null;
    return cache;
  })().catch((err) => {
    inflight = null;
    throw err;
  });

  return inflight;
}

export async function warmCatalogueCache(): Promise<void> {
  try {
    await getCatalogue();
  } catch (err) {
    console.warn('Catalogue warm-up skipped:', err instanceof Error ? err.message : err);
  }
}
