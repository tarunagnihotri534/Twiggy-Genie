export type DishIconId =
  | 'plate'
  | 'biryani'
  | 'curry'
  | 'rice'
  | 'flatbread'
  | 'dumpling'
  | 'vada'
  | 'roll'
  | 'burger'
  | 'sandwich'
  | 'pizza'
  | 'pasta'
  | 'noodles'
  | 'salad'
  | 'thali'
  | 'pan'
  | 'chicken'
  | 'meat'
  | 'egg'
  | 'fish'
  | 'prawn'
  | 'crab'
  | 'soup'
  | 'fries'
  | 'chaat'
  | 'gulab'
  | 'custard'
  | 'chocolate'
  | 'cake'
  | 'icecream'
  | 'candy'
  | 'cheese'
  | 'coffee'
  | 'tea'
  | 'lassi'
  | 'juice'
  | 'fruit'
  | 'spicy'
  | 'skewers'
  | 'bread'
  | 'taco';

export interface DishIconMeta {
  id: DishIconId;
  symbolId: string;
  label: string;
  tintClass: string;
  matchedBy: 'keyword' | 'cuisine' | 'fallback';
}

interface IconRule {
  pattern: RegExp;
  id: DishIconId;
  label: string;
  tintClass: string;
}

const KEYWORD_RULES: IconRule[] = [
  // Specific multi-word or high-priority formats first ("Paneer Roll" -> roll, "Chicken Biryani" -> biryani)
  { pattern: /\b(biryani|pulao)\b/, id: 'biryani', label: 'Biryani', tintClass: 'bg-amber-500/12 border-amber-500/20' },
  { pattern: /\b(roll|rolls|wrap|wraps|kathi|frankie)\b/, id: 'roll', label: 'Roll', tintClass: 'bg-orange-500/12 border-orange-500/20' },
  { pattern: /\b(thali|platter)\b/, id: 'thali', label: 'Thali', tintClass: 'bg-amber-500/12 border-amber-500/20' },
  { pattern: /\b(salad|sprouts|quinoa)\b/, id: 'salad', label: 'Salad', tintClass: 'bg-emerald-500/12 border-emerald-500/20' },
  { pattern: /\b(soup|shorba)\b/, id: 'soup', label: 'Soup', tintClass: 'bg-orange-500/12 border-orange-500/20' },
  { pattern: /\b(noodles|hakka|chowmein|ramen)\b/, id: 'noodles', label: 'Noodles', tintClass: 'bg-amber-500/12 border-amber-500/20' },
  { pattern: /\b(fried rice|jeera rice|lemon rice|rice|khichdi|upma)\b/, id: 'rice', label: 'Rice dish', tintClass: 'bg-yellow-500/12 border-yellow-500/20' },
  { pattern: /\b(dosa|paratha|naan|roti|kulcha|bhature|uttapam|chapati)\b/, id: 'flatbread', label: 'Flatbread', tintClass: 'bg-amber-500/12 border-amber-500/20' },
  { pattern: /\b(idli|momos|momo|dimsum|dumpling)\b/, id: 'dumpling', label: 'Steamed dish', tintClass: 'bg-stone-500/12 border-stone-500/20' },
  { pattern: /\b(vada pav|dabeli|burger)\b/, id: 'burger', label: 'Burger & Pav', tintClass: 'bg-orange-500/12 border-orange-500/20' },
  { pattern: /\b(vada|medu)\b/, id: 'vada', label: 'Vada', tintClass: 'bg-amber-500/12 border-amber-500/20' },
  { pattern: /\b(sandwich|toast)\b/, id: 'sandwich', label: 'Sandwich', tintClass: 'bg-yellow-500/12 border-yellow-500/20' },
  { pattern: /\b(pizza)\b/, id: 'pizza', label: 'Pizza', tintClass: 'bg-red-500/12 border-red-500/20' },
  { pattern: /\b(pasta|spaghetti|penne|macaroni)\b/, id: 'pasta', label: 'Pasta', tintClass: 'bg-amber-500/12 border-amber-500/20' },
  { pattern: /\b(fries|french fries|wedges)\b/, id: 'fries', label: 'Fries', tintClass: 'bg-yellow-500/12 border-yellow-500/20' },
  { pattern: /\b(chaat|pani puri|bhel|samosa|kachori|pakora|pav bhaji|bhaji)\b/, id: 'chaat', label: 'Street food', tintClass: 'bg-orange-500/12 border-orange-500/20' },

  // Drinks (checked before masala/fruit so "Masala Chai" -> tea, "Mango Lassi" -> lassi)
  { pattern: /\b(coffee|espresso|latte|cappuccino)\b/, id: 'coffee', label: 'Coffee', tintClass: 'bg-stone-500/15 border-stone-500/25' },
  { pattern: /\b(tea|chai)\b/, id: 'tea', label: 'Tea', tintClass: 'bg-emerald-500/12 border-emerald-500/20' },
  { pattern: /\b(lassi|milkshake|shake|buttermilk|chaas)\b/, id: 'lassi', label: 'Lassi & Shake', tintClass: 'bg-sky-500/12 border-sky-500/20' },
  { pattern: /\b(juice|mojito|lemonade|cooler)\b/, id: 'juice', label: 'Juice', tintClass: 'bg-orange-500/12 border-orange-500/20' },

  // Seafood & proteins
  { pattern: /\b(prawn|prawns|shrimp)\b/, id: 'prawn', label: 'Prawn', tintClass: 'bg-rose-500/12 border-rose-500/20' },
  { pattern: /\b(crab)\b/, id: 'crab', label: 'Crab', tintClass: 'bg-red-500/12 border-red-500/20' },
  { pattern: /\b(fish|pomfret|surmai|salmon)\b/, id: 'fish', label: 'Fish', tintClass: 'bg-sky-500/12 border-sky-500/20' },
  { pattern: /\b(tikka|kebab|tandoori|skewers)\b/, id: 'skewers', label: 'Tikka & Grill', tintClass: 'bg-orange-500/12 border-orange-500/20' },
  { pattern: /\b(manchurian|chilli paneer|kung pao|kadai|butter chicken|rogan josh|dal|curry|masala|chettinad)\b/, id: 'curry', label: 'Curry & Gravy', tintClass: 'bg-amber-500/12 border-amber-500/20' },
  { pattern: /\b(chicken|wings)\b/, id: 'chicken', label: 'Chicken', tintClass: 'bg-orange-500/12 border-orange-500/20' },
  { pattern: /\b(mutton|lamb|gosht)\b/, id: 'meat', label: 'Mutton', tintClass: 'bg-rose-500/12 border-rose-500/20' },
  { pattern: /\b(egg|omelette|bhurji)\b/, id: 'egg', label: 'Egg', tintClass: 'bg-yellow-500/12 border-yellow-500/20' },
  { pattern: /\b(paneer|cheese)\b/, id: 'cheese', label: 'Paneer', tintClass: 'bg-amber-500/12 border-amber-500/20' },
  { pattern: /\b(bowl)\b/, id: 'pan', label: 'Bowl', tintClass: 'bg-emerald-500/12 border-emerald-500/20' },

  // Desserts & sweets
  { pattern: /\b(gulab jamun|jamun|laddu|jalebi)\b/, id: 'gulab', label: 'Indian sweet', tintClass: 'bg-pink-500/12 border-pink-500/20' },
  { pattern: /\b(rasmalai|custard|kheer|pudding|halwa)\b/, id: 'custard', label: 'Dessert', tintClass: 'bg-amber-500/12 border-amber-500/20' },
  { pattern: /\b(brownie|chocolate|choco|fudge)\b/, id: 'chocolate', label: 'Chocolate', tintClass: 'bg-stone-500/15 border-stone-500/25' },
  { pattern: /\b(ice cream|gelato|kulfi|sundae)\b/, id: 'icecream', label: 'Ice cream', tintClass: 'bg-pink-500/12 border-pink-500/20' },
  { pattern: /\b(cake|pastry|cheesecake|dessert)\b/, id: 'cake', label: 'Cake', tintClass: 'bg-pink-500/12 border-pink-500/20' },
  { pattern: /\b(chikki|barfi|candy)\b/, id: 'candy', label: 'Sweet', tintClass: 'bg-amber-500/12 border-amber-500/20' },
];

const CUISINE_MAP: Record<string, { id: DishIconId; label: string; tintClass: string }> = {
  'south indian': { id: 'flatbread', label: 'South Indian', tintClass: 'bg-amber-500/12 border-amber-500/20' },
  'north indian': { id: 'curry', label: 'North Indian', tintClass: 'bg-orange-500/12 border-orange-500/20' },
  chinese: { id: 'noodles', label: 'Chinese', tintClass: 'bg-red-500/12 border-red-500/20' },
  'street food': { id: 'chaat', label: 'Street Food', tintClass: 'bg-orange-500/12 border-orange-500/20' },
  healthy: { id: 'salad', label: 'Healthy', tintClass: 'bg-emerald-500/12 border-emerald-500/20' },
  seafood: { id: 'fish', label: 'Seafood', tintClass: 'bg-sky-500/12 border-sky-500/20' },
  biryani: { id: 'biryani', label: 'Biryani', tintClass: 'bg-amber-500/12 border-amber-500/20' },
  desserts: { id: 'cake', label: 'Desserts', tintClass: 'bg-pink-500/12 border-pink-500/20' },
  italian: { id: 'pizza', label: 'Italian', tintClass: 'bg-red-500/12 border-red-500/20' },
};

export function getDishIcon(dish: {
  name?: string | null;
  cuisine?: string | null;
}): DishIconMeta {
  const lowerName = (dish.name ?? '').toLowerCase();
  for (const rule of KEYWORD_RULES) {
    if (rule.pattern.test(lowerName)) {
      return {
        id: rule.id,
        symbolId: `dish-${rule.id}`,
        label: rule.label,
        tintClass: rule.tintClass,
        matchedBy: 'keyword',
      };
    }
  }

  const lowerCuisine = (dish.cuisine ?? '').toLowerCase().trim();
  const cuisineHit = CUISINE_MAP[lowerCuisine];
  if (cuisineHit) {
    return {
      id: cuisineHit.id,
      symbolId: `dish-${cuisineHit.id}`,
      label: cuisineHit.label,
      tintClass: cuisineHit.tintClass,
      matchedBy: 'cuisine',
    };
  }

  return {
    id: 'plate',
    symbolId: 'dish-plate',
    label: 'Dish',
    tintClass: 'bg-zinc-500/10 border-zinc-500/20',
    matchedBy: 'fallback',
  };
}

export function getCuisineIcon(cuisine?: string | null): DishIconMeta {
  const lowerCuisine = (cuisine ?? '').toLowerCase().trim();
  const hit = CUISINE_MAP[lowerCuisine];
  if (hit) {
    return {
      id: hit.id,
      symbolId: `dish-${hit.id}`,
      label: hit.label,
      tintClass: hit.tintClass,
      matchedBy: 'cuisine',
    };
  }
  return {
    id: 'plate',
    symbolId: 'dish-plate',
    label: cuisine || 'Restaurant',
    tintClass: 'bg-zinc-500/10 border-zinc-500/20',
    matchedBy: 'fallback',
  };
}
