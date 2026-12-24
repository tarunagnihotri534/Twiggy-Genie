import fs from 'fs';
import path from 'path';
import { getDishIcon } from '../apps/web/src/lib/dish-icons';

const root = path.resolve(__dirname, '..');
const dishes = JSON.parse(
  fs.readFileSync(path.join(root, 'data', 'dishes.json'), 'utf-8'),
) as Array<{ id: string; restaurant_id: string; name: string }>;
const restaurants = JSON.parse(
  fs.readFileSync(path.join(root, 'data', 'restaurants.json'), 'utf-8'),
) as Array<{ id: string; cuisine: string }>;

const cuisineByRest = new Map(restaurants.map((r) => [r.id, r.cuisine]));

let keywordCount = 0;
let cuisineCount = 0;
const genericDishes: string[] = [];

for (const d of dishes) {
  const icon = getDishIcon({
    name: d.name,
    cuisine: cuisineByRest.get(d.restaurant_id),
  });
  if (icon.matchedBy === 'keyword') {
    keywordCount++;
  } else if (icon.matchedBy === 'cuisine') {
    cuisineCount++;
  } else {
    genericDishes.push(`${d.id}: ${d.name}`);
  }
}

const total = dishes.length;
const specific = keywordCount + cuisineCount;
const pct = ((specific / total) * 100).toFixed(2);

console.log(`Total dishes: ${total}`);
console.log(`Specific icon coverage: ${specific}/${total} (${pct}%)`);
console.log(`  - Matched by keyword: ${keywordCount}`);
console.log(`  - Matched by cuisine: ${cuisineCount}`);
console.log(`  - Generic fallback:   ${genericDishes.length}`);
if (genericDishes.length > 0) {
  console.log('Dishes using generic plate icon:', genericDishes.slice(0, 30));
}
