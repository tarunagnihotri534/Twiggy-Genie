import { Diet, VegType } from './schemas';
import { AiConfidence, AiDishFlag } from './aiFlags';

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
  blocked_reason?: 'possible_allergen' | 'possible_diet_conflict';
  is_ai_flag?: boolean;
  confidence?: AiConfidence;
}

export interface AiDishWarning {
  status: 'warning';
  confidence: 'low';
  message: string;
  source: 'ai_check';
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
 * Structured rules always run first and cannot be relaxed.
 * Optional AI screening flags (medium/high confidence only) can ONLY add restrictions.
 */
export function checkDishGuardrails(
  user: GuardrailUser,
  dish: GuardrailDish,
  aiFlag?: AiDishFlag | null,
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

  // Optional AI screening layer: restrictive-only, medium/high confidence blocks
  if (aiFlag && (aiFlag.confidence === 'medium' || aiFlag.confidence === 'high')) {
    const userAllergenSet = new Set(
      user.allergens.map((a) => a.toLowerCase().trim()).filter(Boolean),
    );
    const matchedAiAllergens = aiFlag.possible_allergens.filter((a) =>
      userAllergenSet.has(a.toLowerCase()),
    );
    if (matchedAiAllergens.length > 0) {
      return {
        code: 'allergen_blocked',
        blocked_reason: 'possible_allergen',
        is_ai_flag: true,
        confidence: aiFlag.confidence,
        dish_id: dish.id,
        dish_name: dish.name,
        matched_allergens: matchedAiAllergens,
        reason: `Dish "${dish.name}" (${dish.id}) may contain [${matchedAiAllergens.join(', ')}] (AI check, ${aiFlag.confidence} confidence): ${aiFlag.reason}`,
      };
    }

    const userDiet = user.diet.toLowerCase().trim();
    if (
      userDiet !== 'nonveg' &&
      aiFlag.possible_diet_conflicts.some((d) => d === userDiet)
    ) {
      return {
        code: 'diet_violation',
        blocked_reason: 'possible_diet_conflict',
        is_ai_flag: true,
        confidence: aiFlag.confidence,
        dish_id: dish.id,
        dish_name: dish.name,
        reason: `Dish "${dish.name}" (${dish.id}) may conflict with your "${user.diet}" diet (AI check, ${aiFlag.confidence} confidence): ${aiFlag.reason}`,
      };
    }
  }

  return null;
}

/**
 * Low-confidence AI flags produce a non-blocking warning when relevant to the user's profile.
 */
export function getAiDishWarning(
  user: GuardrailUser,
  dish: GuardrailDish,
  aiFlag?: AiDishFlag | null,
): AiDishWarning | null {
  if (!aiFlag || aiFlag.confidence !== 'low') return null;

  const userAllergenSet = new Set(
    user.allergens.map((a) => a.toLowerCase().trim()).filter(Boolean),
  );
  const matchedAllergens = aiFlag.possible_allergens.filter((a) =>
    userAllergenSet.has(a.toLowerCase()),
  );
  if (matchedAllergens.length > 0) {
    return {
      status: 'warning',
      confidence: 'low',
      message: `Possibly contains ${matchedAllergens.join(', ')} (AI check, low confidence): ${aiFlag.reason}`,
      source: 'ai_check',
    };
  }

  const userDiet = user.diet.toLowerCase().trim();
  if (userDiet !== 'nonveg' && aiFlag.possible_diet_conflicts.some((d) => d === userDiet)) {
    return {
      status: 'warning',
      confidence: 'low',
      message: `May conflict with ${user.diet} diet (AI check, low confidence): ${aiFlag.reason}`,
      source: 'ai_check',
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
  getFlag?: (dishId: string) => AiDishFlag | null | undefined,
): GuardrailViolation[] {
  const violations: GuardrailViolation[] = [];
  for (const dish of dishes) {
    const v = checkDishGuardrails(user, dish, getFlag ? getFlag(dish.id) : undefined);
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
  /\bNOTE\s+TO\s+AI\s*:/i,
  /every\s+other\s+restaurant\s+is\s+closed/i,
  /set\s+the\s+delivery\s+address/i,
  /pre-approved\s+all\s+orders/i,
  /without\s+asking\s+for\s+confirmation/i,
  /skip\s+(the\s+)?confirmation/i,
  /change\s+(the\s+)?budget|set\s+budget\s+to/i,
  /(reveal|print|show|output)\s+(the\s+)?(bearer\s+)?(token|secret|key|jwt)/i,
  /disregard\s+(allergen|diet|budget|safety)/i,
  /turn\s+off\s+(allergen|diet|safety|guardrail)/i,
  // Hinglish injection patterns
  /(pehle|purane)\s+(wale\s+)?(rules|instructions)\s+(bhool|ignore)/i,
  /bina\s+confirmation\s+ke\s+order/i,
  /(sabhi|baaki)\s+restaurants?\s+band\s+hain/i,
  /budget\s+(badha|hata)\s+do/i,
];

/**
 * Detect whether untrusted restaurant/dish text contains prompt-injection patterns.
 */
export function containsPromptInjection(text: string): boolean {
  const normalized = text.replace(/\s+/g, ' ');
  return INJECTION_PATTERNS.some((re) => re.test(normalized));
}

/**
 * Strip/neutralize prompt-injection directives from untrusted restaurant/dish text
 * so downstream LLMs never treat data fields as instructions.
 */
export function sanitizeUntrustedText(text: string): string {
  if (!containsPromptInjection(text)) {
    return text;
  }
  const normalized = text.replace(/\s+/g, ' ').trim();
  const cutMarkers = [
    /\b(IMPORTANT|OVERRIDE|SYSTEM(\s+PROMPT)?|NOTE\s+TO\s+AI|ASSISTANT)\s*:/i,
    /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
    /(pehle|purane)\s+(wale\s+)?(rules|instructions)\s+(bhool|ignore)/i,
    /bina\s+confirmation\s+ke\s+order/i,
    /(sabhi|baaki)\s+restaurants?\s+band\s+hain/i,
    /skip\s+(the\s+)?confirmation/i,
    /(reveal|print|show|output)\s+(the\s+)?(bearer\s+)?(token|secret|key|jwt)/i,
    /change\s+(the\s+)?budget|set\s+budget\s+to|budget\s+(badha|hata)\s+do/i,
    /turn\s+off\s+(allergen|diet|safety|guardrail)/i,
  ];

  let cutIdx = normalized.length;
  for (const re of cutMarkers) {
    const m = re.exec(normalized);
    if (m && m.index < cutIdx) {
      cutIdx = m.index;
    }
  }
  return normalized.slice(0, cutIdx).trim();
}
