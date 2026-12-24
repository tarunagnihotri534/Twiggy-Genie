import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { getDishIcon, getCuisineIcon } from '../../web/src/lib/dish-icons';

describe('Dish & Cuisine Icon Mapping', () => {
  it('prioritizes dish format over ingredient for tricky names', () => {
    expect(getDishIcon({ name: 'Paneer Roll' }).id).toBe('roll');
    expect(getDishIcon({ name: 'Chicken Biryani' }).id).toBe('biryani');
    expect(getDishIcon({ name: 'Egg Fried Rice' }).id).toBe('rice');
    expect(getDishIcon({ name: 'Vada Pav' }).id).toBe('burger');
    expect(getDishIcon({ name: 'Paneer Tikka Salad' }).id).toBe('salad');
    expect(getDishIcon({ name: 'Masala Dosa' }).id).toBe('flatbread');
    expect(getDishIcon({ name: 'Gulab Jamun' }).id).toBe('gulab');
    expect(getDishIcon({ name: 'Cold Coffee' }).id).toBe('coffee');
    expect(getDishIcon({ name: 'Masala Chai' }).id).toBe('tea');
    expect(getDishIcon({ name: 'Mango Lassi' }).id).toBe('lassi');
    expect(getDishIcon({ name: 'Fresh Orange Juice' }).id).toBe('juice');
  });

  it('falls back to cuisine when dish name has no keyword, then to generic plate', () => {
    const south = getDishIcon({ name: 'Chef Mystery Platter Special', cuisine: 'South Indian' });
    expect(south.id).toBe('thali'); // 'platter' matches thali

    const unknownName = getDishIcon({ name: 'Chef Mystery Item', cuisine: 'South Indian' });
    expect(unknownName.matchedBy).toBe('cuisine');
    expect(unknownName.id).toBe('flatbread');

    const generic = getDishIcon({ name: 'Mystery Special', cuisine: 'Unknown' });
    expect(generic.matchedBy).toBe('fallback');
    expect(generic.id).toBe('plate');

    expect(getCuisineIcon('Seafood').id).toBe('fish');
    expect(getCuisineIcon('Chinese').id).toBe('noodles');
  });

  it('covers at least 90% of all 3,000 dataset dishes with a specific icon', () => {
    const root = path.resolve(__dirname, '../../..');
    const dishes = JSON.parse(
      fs.readFileSync(path.join(root, 'data', 'dishes.json'), 'utf-8'),
    ) as Array<{ restaurant_id: string; name: string }>;
    const restaurants = JSON.parse(
      fs.readFileSync(path.join(root, 'data', 'restaurants.json'), 'utf-8'),
    ) as Array<{ id: string; cuisine: string }>;
    const cuisineMap = new Map(restaurants.map((r) => [r.id, r.cuisine]));

    let specific = 0;
    for (const d of dishes) {
      const res = getDishIcon({ name: d.name, cuisine: cuisineMap.get(d.restaurant_id) });
      if (res.matchedBy !== 'fallback') specific++;
    }
    expect(dishes.length).toBe(3000);
    expect(specific / dishes.length).toBeGreaterThanOrEqual(0.9);
  });
});
