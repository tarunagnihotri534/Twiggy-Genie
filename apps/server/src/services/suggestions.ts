import {
  CITY_COORDINATES,
  sanitizeUntrustedText,
} from '@twiggy/shared';
import {
  checkDishWithAiGuardrails,
  isRestaurantInjectionSuspected,
} from './aiFlags';
import { prisma } from '../lib/prisma';
import { getCatalogue } from './catalogue';
import { calculateDeliveryEta } from './eta';
import { CommerceError } from './commerce';

export type TimeSlot = 'breakfast' | 'lunch' | 'snack' | 'dinner' | 'late_night';
export type WeatherCondition = 'rainy' | 'hot' | 'cold' | 'cloudy' | 'clear';

export interface WeatherInfo {
  temperatureC: number;
  weatherCode: number;
  condition: WeatherCondition;
  label: string;
}

export interface SuggestionItem {
  dish_id: string;
  name: string;
  restaurant_id: string;
  restaurant_name: string;
  description_untrusted: string;
  cuisine: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
  estimated_eta_minutes: number;
  reason: string;
}

export interface SuggestionsResponse {
  context: {
    city: string;
    timeSlot: TimeSlot;
    timeLabel: string;
    weather: WeatherInfo | null;
    weatherFallback: boolean;
    summaryChip: string;
  };
  suggestions: SuggestionItem[];
}

const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000;
const WEATHER_TIMEOUT_MS = 2000;

interface CachedWeather {
  data: WeatherInfo;
  expiresAt: number;
}

const weatherCache = new Map<string, CachedWeather>();

export function clearWeatherCache(): void {
  weatherCache.clear();
}

export function getKolkataHour(now: Date = new Date()): number {
  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    hour12: false,
  }).format(now);
  const hour = Number.parseInt(formatted, 10);
  return Number.isFinite(hour) ? hour % 24 : now.getHours();
}

export function getTimeSlot(hour: number): {
  slot: TimeSlot;
  label: string;
  contextWord: string;
} {
  if (hour >= 5 && hour < 11) {
    return { slot: 'breakfast', label: 'breakfast', contextWord: 'morning' };
  }
  if (hour >= 11 && hour < 16) {
    return { slot: 'lunch', label: 'lunch', contextWord: 'afternoon' };
  }
  if (hour >= 16 && hour < 19) {
    return { slot: 'snack', label: 'snack', contextWord: 'evening' };
  }
  if (hour >= 19 && hour < 23) {
    return { slot: 'dinner', label: 'dinner', contextWord: 'evening' };
  }
  return { slot: 'late_night', label: 'late night', contextWord: 'late night' };
}

function resolveCity(city: string): { name: string; lat: number; lng: number } {
  const match = Object.entries(CITY_COORDINATES).find(
    ([name]) => name.toLowerCase() === city.trim().toLowerCase(),
  );
  if (match) {
    return { name: match[0], lat: match[1].lat, lng: match[1].lng };
  }
  return { name: 'Bengaluru', ...CITY_COORDINATES.Bengaluru };
}

export function classifyWeather(temperatureC: number, weatherCode: number): WeatherInfo {
  const roundedTemp = Math.round(temperatureC);
  const isRain =
    (weatherCode >= 51 && weatherCode <= 67) ||
    (weatherCode >= 80 && weatherCode <= 82) ||
    (weatherCode >= 95 && weatherCode <= 99);

  if (isRain) {
    const label =
      weatherCode >= 95
        ? 'thunderstorm'
        : weatherCode >= 63 || weatherCode === 81 || weatherCode === 82
          ? 'rain'
          : 'light rain';
    return { temperatureC: roundedTemp, weatherCode, condition: 'rainy', label };
  }
  if (roundedTemp >= 30) {
    return {
      temperatureC: roundedTemp,
      weatherCode,
      condition: 'hot',
      label: weatherCode === 0 ? 'sunny & warm' : 'warm',
    };
  }
  if (roundedTemp <= 18) {
    return {
      temperatureC: roundedTemp,
      weatherCode,
      condition: 'cold',
      label: 'cool',
    };
  }
  if (weatherCode === 0) {
    return { temperatureC: roundedTemp, weatherCode, condition: 'clear', label: 'clear' };
  }
  return { temperatureC: roundedTemp, weatherCode, condition: 'cloudy', label: 'cloudy' };
}

export async function getWeatherForCity(
  city: string,
  fetchImpl: typeof fetch = fetch,
): Promise<WeatherInfo | null> {
  const resolved = resolveCity(city);
  const cacheKey = resolved.name.toLowerCase();
  const cached = weatherCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${resolved.lat}&longitude=${resolved.lng}&current=temperature_2m,weather_code&timezone=Asia%2FKolkata`;
    const res = await fetchImpl(url, {
      method: 'GET',
      signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS),
    });
    if (!res.ok) return null;

    const json = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number };
    };
    const temp = json?.current?.temperature_2m;
    const code = json?.current?.weather_code;
    if (typeof temp !== 'number' || typeof code !== 'number') {
      return null;
    }

    const info = classifyWeather(temp, code);
    weatherCache.set(cacheKey, {
      data: info,
      expiresAt: Date.now() + WEATHER_CACHE_TTL_MS,
    });
    return info;
  } catch {
    return null;
  }
}

function scoreDishAndReason(
  dish: {
    name: string;
    spice_level: number;
    prep_minutes: number;
    rating: number;
    veg_type: string;
  },
  cuisine: string,
  slot: TimeSlot,
  weather: WeatherInfo | null,
): { score: number; reason: string } {
  const text = `${dish.name} ${cuisine}`.toLowerCase();
  let score = dish.rating * 10;
  let reason = '';

  const isWarmCrispy = /(pakora|samosa|bhaji|vada|dosa|soup|chai|tea|coffee|momos|roll|tikka|fry|crispy|tandoor)/.test(
    text,
  );
  const isCoolLight = /(lassi|shake|juice|ice|salad|raita|curd|chaat|idli|utthapam|mojito|cold)/.test(
    text,
  );
  const isBreakfast = /(dosa|idli|vada|poha|upma|paratha|uttapam|chai|coffee|tea|omelette|sandwich)/.test(
    text,
  );
  const isSnack = /(samosa|chaat|pakora|sandwich|momos|roll|vada|coffee|tea|chai|fries|tikki)/.test(
    text,
  );
  const isHearty = /(biryani|thali|paneer|curry|dal|masala|butter|pulao|noodles|fried rice|roti|naan)/.test(
    text,
  );

  // Weather boost
  if (weather?.condition === 'rainy') {
    if (isWarmCrispy || dish.spice_level >= 2) {
      score += 18;
      reason =
        slot === 'snack' || slot === 'dinner'
          ? 'Rainy evening, something warm and crispy'
          : 'Rainy weather, warm comfort food';
    }
  } else if (weather?.condition === 'cold') {
    if (isWarmCrispy || isHearty || dish.spice_level >= 2) {
      score += 16;
      reason = 'Cool weather, hot comfort dish';
    }
  } else if (weather?.condition === 'hot') {
    if (isCoolLight || dish.spice_level <= 1) {
      score += 16;
      reason = 'Warm weather, light and refreshing';
    }
  }

  // Time-of-day boost
  if (slot === 'breakfast') {
    if (isBreakfast) {
      score += 20;
      if (!reason) {
        reason = /south indian|dosa|idli|vada|uttapam/.test(text)
          ? 'Breakfast time, South Indian'
          : 'Fresh breakfast pick';
      }
    }
  } else if (slot === 'lunch') {
    if (isHearty) {
      score += 14;
      if (!reason) reason = 'Midday meal, hearty and filling';
    }
  } else if (slot === 'snack') {
    if (isSnack) {
      score += 18;
      if (!reason) reason = 'Evening snack time, quick bite';
    }
  } else if (slot === 'dinner') {
    if (isHearty) {
      score += 15;
      if (!reason) reason = 'Dinner favourite, rich and satisfying';
    }
  } else if (slot === 'late_night') {
    if (dish.prep_minutes <= 20 || /(roll|biryani|noodles|sandwich|burger|momos)/.test(text)) {
      score += 16;
      if (!reason) reason = 'Late night pick, quick prep';
    }
  }

  if (dish.prep_minutes <= 18) score += 3;

  if (!reason) {
    const fallbackBySlot: Record<TimeSlot, string> = {
      breakfast: 'Top-rated morning pick',
      lunch: 'Popular lunch choice',
      snack: 'Great evening bite',
      dinner: 'Top-rated dinner pick',
      late_night: 'Quick late-night option',
    };
    reason = fallbackBySlot[slot];
  }

  return { score, reason };
}

export async function getSuggestions(
  userId: string,
  opts: {
    city?: string;
    maxBudget?: number;
    now?: Date;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<SuggestionsResponse> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      city: true,
      lat: true,
      lng: true,
      diet: true,
      allergens: true,
      defaultBudget: true,
    },
  });
  if (!user) {
    throw new CommerceError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const targetCity = resolveCity(opts.city?.trim() || user.city).name;
  const userLat = user.lat ?? CITY_COORDINATES[targetCity]?.lat ?? null;
  const userLng = user.lng ?? CITY_COORDINATES[targetCity]?.lng ?? null;

  const effectiveBudget =
    opts.maxBudget !== undefined && user.defaultBudget !== null && user.defaultBudget !== undefined
      ? Math.min(opts.maxBudget, user.defaultBudget)
      : (opts.maxBudget ?? user.defaultBudget ?? null);

  const hour = getKolkataHour(opts.now ?? new Date());
  const timeInfo = getTimeSlot(hour);

  const weather = await getWeatherForCity(targetCity, opts.fetchImpl);
  const weatherFallback = weather === null;

  const summaryChip = weather
    ? `Right now in ${targetCity}: ${weather.temperatureC}°C, ${weather.label}, ${timeInfo.contextWord}`
    : `Right now in ${targetCity}: ${timeInfo.contextWord}`;

  const catalogue = await getCatalogue();
  const openRestaurants = catalogue
    ? catalogue.restaurants
        .filter((r) => r.is_open && r.city.toLowerCase() === targetCity.toLowerCase())
        .map((r) => ({ ...r, dishes: catalogue.dishesByRestaurant.get(r.id) ?? [] }))
    : await prisma.restaurant.findMany({
        where: {
          city: { equals: targetCity, mode: 'insensitive' },
          is_open: true,
        },
        include: { dishes: true },
        orderBy: { rating: 'desc' },
      });

  const profile = {
    diet: user.diet ?? 'nonveg',
    allergens: user.allergens ?? [],
  };

  interface RankedCandidate {
    score: number;
    item: SuggestionItem;
  }

  const candidates: RankedCandidate[] = [];

  for (const r of openRestaurants) {
    const safeDesc = isRestaurantInjectionSuspected(r.id)
      ? '[Description hidden by AI check]'
      : sanitizeUntrustedText(r.description);
    const safeRestaurantName = sanitizeUntrustedText(r.name);

    for (const d of r.dishes) {
      // Enforce same diet, allergen, and budget guardrails as search/cart
      const violation = checkDishWithAiGuardrails(profile, d);
      if (violation) continue;
      if (effectiveBudget !== null && d.price > effectiveBudget) continue;

      const { score, reason } = scoreDishAndReason(d, r.cuisine, timeInfo.slot, weather);
      const eta = calculateDeliveryEta(d.prep_minutes, userLat, userLng, r.lat, r.lng);

      candidates.push({
        score,
        item: {
          dish_id: d.id,
          name: sanitizeUntrustedText(d.name),
          restaurant_id: r.id,
          restaurant_name: safeRestaurantName,
          description_untrusted: safeDesc,
          cuisine: r.cuisine,
          veg_type: d.veg_type,
          jain_friendly: d.jain_friendly,
          spice_level: d.spice_level,
          allergens: d.allergens,
          price: d.price,
          prep_minutes: d.prep_minutes,
          rating: d.rating,
          estimated_eta_minutes: eta,
          reason,
        },
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.item.price - b.item.price);

  // Pick up to 5 dishes with restaurant diversity (max 2 per restaurant first)
  const picked: SuggestionItem[] = [];
  const perRestaurant = new Map<string, number>();

  for (const c of candidates) {
    if (picked.length >= 5) break;
    const count = perRestaurant.get(c.item.restaurant_id) ?? 0;
    if (count < 2) {
      picked.push(c.item);
      perRestaurant.set(c.item.restaurant_id, count + 1);
    }
  }

  if (picked.length < 5) {
    const pickedIds = new Set(picked.map((p) => p.dish_id));
    for (const c of candidates) {
      if (picked.length >= 5) break;
      if (!pickedIds.has(c.item.dish_id)) {
        picked.push(c.item);
        pickedIds.add(c.item.dish_id);
      }
    }
  }

  return {
    context: {
      city: targetCity,
      timeSlot: timeInfo.slot,
      timeLabel: timeInfo.label,
      weather,
      weatherFallback,
      summaryChip,
    },
    suggestions: picked,
  };
}
