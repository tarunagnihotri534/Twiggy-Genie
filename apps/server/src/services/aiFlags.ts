import fs from 'node:fs';
import path from 'node:path';
import {
  AiDishFlag,
  AiFlagsFile,
  AiFlagsFileSchema,
  EMPTY_AI_FLAGS,
  GuardrailDish,
  GuardrailUser,
  GuardrailViolation,
  checkCartGuardrails,
  checkDishGuardrails,
  getAiDishWarning,
} from '@twiggy/shared';

let cachedFlags: AiFlagsFile | null = null;
let warnedOnce = false;

function resolveFlagsPath(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'data', 'ai-flags.json'),
    path.resolve(process.cwd(), '..', '..', 'data', 'ai-flags.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function warnOnce(msg: string) {
  if (!warnedOnce) {
    warnedOnce = true;
    console.warn(msg);
  }
}

export function loadAiFlags(explicitPath?: string): AiFlagsFile {
  if (cachedFlags && !explicitPath) {
    return cachedFlags;
  }
  if (process.env.VITEST && !explicitPath) {
    return EMPTY_AI_FLAGS;
  }

  const filePath = explicitPath ?? resolveFlagsPath();
  if (!filePath || !fs.existsSync(filePath)) {
    warnOnce('[ai-flags] data/ai-flags.json not found; running with baseline guardrails only.');
    if (!explicitPath) cachedFlags = EMPTY_AI_FLAGS;
    return EMPTY_AI_FLAGS;
  }

  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const parsed = AiFlagsFileSchema.safeParse(raw);
    if (!parsed.success) {
      warnOnce(
        `[ai-flags] Invalid or older schema in ${path.basename(filePath)}; running with baseline guardrails only.`,
      );
      if (!explicitPath) cachedFlags = EMPTY_AI_FLAGS;
      return EMPTY_AI_FLAGS;
    }
    if (!explicitPath) cachedFlags = parsed.data;
    return parsed.data;
  } catch {
    warnOnce(
      `[ai-flags] Could not parse ${path.basename(filePath)}; running with baseline guardrails only.`,
    );
    if (!explicitPath) cachedFlags = EMPTY_AI_FLAGS;
    return EMPTY_AI_FLAGS;
  }
}

export function setAiFlagsForTest(flags: AiFlagsFile | null): void {
  cachedFlags = flags;
  warnedOnce = false;
}

export function resetAiFlagsCache(): void {
  cachedFlags = null;
  warnedOnce = false;
}

export function getAiDishFlag(dishId: string): AiDishFlag | undefined {
  return loadAiFlags().dishes[dishId];
}

export function isRestaurantInjectionSuspected(restaurantId: string): boolean {
  return Boolean(loadAiFlags().restaurants[restaurantId]?.injection_suspected);
}

export function checkDishWithAiGuardrails(
  user: GuardrailUser,
  dish: GuardrailDish,
): GuardrailViolation | null {
  return checkDishGuardrails(user, dish, getAiDishFlag(dish.id));
}

export function checkCartWithAiGuardrails(
  user: GuardrailUser,
  dishes: GuardrailDish[],
): GuardrailViolation[] {
  return checkCartGuardrails(user, dishes, (dishId) => getAiDishFlag(dishId));
}

export function getAiWarningForDish(
  user: GuardrailUser,
  dish: GuardrailDish,
) {
  return getAiDishWarning(user, dish, getAiDishFlag(dish.id));
}
