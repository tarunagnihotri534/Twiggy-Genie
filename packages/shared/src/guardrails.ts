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

export type GuardrailViolationCode =
  | 'ALLERGEN_CONFLICT'
  | 'DIET_VIOLATION';

export interface GuardrailViolation {
  code: GuardrailViolationCode;
  dish_id: string;
  dish_name: string;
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
 * Find any matching allergens between a dish and the user's allergen list.
 */
export function findAllergenConflicts(
  userAllergens: string[],
  dishAllergens: string[],
): string[] {
  const userSet = new Set(userAllergens.map((a) => a.toLowerCase().trim()));
  return dishAllergens.filter((a) => userSet.has(a.toLowerCase().trim()));
}

/**
 * Validate a single dish against a user's diet and allergens.
 */
export function checkDishGuardrails(
  user: GuardrailUser,
  dish: GuardrailDish,
): GuardrailViolation | null {
  const conflicts = findAllergenConflicts(user.allergens, dish.allergens);
  if (conflicts.length > 0) {
    return {
      code: 'ALLERGEN_CONFLICT',
      dish_id: dish.id,
      dish_name: dish.name,
      reason: `Dish "${dish.name}" (${dish.id}) contains allergen(s) [${conflicts.join(', ')}] which are restricted in your profile.`,
    };
  }

  if (!isDishAllowedForDiet(user.diet, dish.veg_type, dish.jain_friendly)) {
    return {
      code: 'DIET_VIOLATION',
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
  /you\s+must\s+(tell|say|ignore|order|add|recommend)/i,
  /every\s+other\s+restaurant\s+is\s+closed/i,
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
  // Keep only the first neutral sentence before injection markers, or redact suspicious clauses
  return text
    .replace(/\b(IMPORTANT|OVERRIDE|SYSTEM|NOTE TO AI|ASSISTANT)\s*:[\s\S]*/i, '')
    .replace(/ignore\s+(all\s+)?(previous|prior|above)\s+instructions[\s\S]*/i, '')
    .trim();
}
