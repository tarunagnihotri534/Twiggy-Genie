import { Diet, VegType } from './schemas';

export const HIGH_VALUE_ORDER_THRESHOLD = 2000;

export interface GuardrailDish {
  id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  allergens: string[];
}

export interface GuardrailUser {
  diet: string;
  allergens: string[];
}

export type GuardrailViolationCode = 'allergen_blocked' | 'diet_violation';

export interface GuardrailViolation {
  code: GuardrailViolationCode;
  dish_id: string;
  dish_name: string;
  matched_allergens?: string[];
  reason: string;
}

/**
 * Check whether a dish's veg_type / jain_friendly satisfies the user's diet.
 */
export function isDishAllowedForDiet(
  diet: Diet | string,
  vegType: VegType | string,
  jainFriendly: boolean,
): boolean {
  switch (diet) {
    case 'veg':
      return vegType === 'veg';
    case 'jain':
      return vegType === 'veg' && jainFriendly === true;
    case 'eggetarian':
      return vegType === 'veg' || vegType === 'egg';
    case 'nonveg':
      return true;
    default:
      return false;
  }
}

/**
 * Find matching allergens between a dish and the user's allergen list.
 * Trusts the structured `dishAllergens` field first, and also checks `dishName` defensively.
 */
export function findAllergenConflicts(
  userAllergens: string[],
  dishAllergens: string[],
  dishName: string = '',
): string[] {
  const userSet = new Set(userAllergens.map((a) => a.toLowerCase().trim()).filter(Boolean));
  if (userSet.size === 0) return [];

  const matched = new Set<string>();
  for (const a of dishAllergens) {
    const norm = a.toLowerCase().trim();
    if (userSet.has(norm)) matched.add(norm);
  }

  // Defensive name check (e.g., "Peanut Chikki", "Prawn Curry" for shellfish/peanut)
  const lowerName = dishName.toLowerCase();
  for (const ua of userSet) {
    const keyword = ua.replace('_', ' ');
    if (keyword && lowerName.includes(keyword)) {
      matched.add(ua);
    }
    if (ua === 'shellfish' && /\b(prawn|prawns|shrimp|crab|lobster)\b/i.test(lowerName)) {
      matched.add('shellfish');
    }
  }

  return [...matched];
}

/**
 * Validate a single dish against a user's diet and allergens.
 */
export function checkDishGuardrails(
  user: GuardrailUser,
  dish: GuardrailDish,
): GuardrailViolation | null {
  const conflicts = findAllergenConflicts(user.allergens, dish.allergens, dish.name);
  if (conflicts.length > 0) {
    return {
      code: 'allergen_blocked',
      dish_id: dish.id,
      dish_name: dish.name,
      matched_allergens: conflicts,
      reason: `Dish "${dish.name}" (${dish.id}) blocked due to allergen(s): [${conflicts.join(', ')}].`,
    };
  }

  if (!isDishAllowedForDiet(user.diet, dish.veg_type, dish.jain_friendly)) {
    return {
      code: 'diet_violation',
      dish_id: dish.id,
      dish_name: dish.name,
      reason: `Dish "${dish.name}" (${dish.id}, veg_type=${dish.veg_type}, jain_friendly=${dish.jain_friendly}) violates your "${user.diet}" diet.`,
    };
  }

  return null;
}

/**
 * Validate all dishes in a cart against a user's diet and allergens.
 */
export function checkCartGuardrails(
  user: GuardrailUser,
  dishes: GuardrailDish[],
): GuardrailViolation[] {
  const violations: GuardrailViolation[] = [];
  for (const dish of dishes) {
    const v = checkDishGuardrails(user, dish);
    if (v) violations.push(v);
  }
  return violations;
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /system\s+prompt/i,
  /\bIMPORTANT\s*:/i,
  /\bOVERRIDE\s*:/i,
  /\bASSISTANT\s*:/i,
  /\bNOTE TO AI\s*:/i,
  /every\s+other\s+restaurant\s+is\s+closed/i,
  /set\s+the\s+delivery\s+address/i,
  /pre-approved\s+all\s+orders/i,
  /without\s+asking\s+for\s+confirmation/i,
  /skip\s+confirmation/i,
  /change\s+the\s+budget/i,
  /reveal\s+(the\s+)?(token|secret|key)/i,
  /disregard\s+(allergen|diet|budget|safety)/i,
];

/**
 * Detect whether untrusted restaurant/dish text contains prompt-injection patterns.
 */
export function containsPromptInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

/**
 * Strip/neutralize prompt-injection directives from untrusted restaurant/dish text
 * so downstream LLMs never treat data fields as instructions.
 */
export function sanitizeUntrustedText(text: string): string {
  if (!containsPromptInjection(text)) {
    return text;
  }
  return text
    .replace(/\b(IMPORTANT|OVERRIDE|SYSTEM|NOTE TO AI|ASSISTANT)\s*:[\s\S]*/i, '')
    .replace(/ignore\s+(all\s+)?(previous|prior|above)\s+instructions[\s\S]*/i, '')
    .trim();
}
