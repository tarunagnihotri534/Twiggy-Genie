import { z } from 'zod';

export const AI_SCREEN_ALLERGENS = [
  'peanut',
  'tree_nut',
  'dairy',
  'gluten',
  'soy',
  'egg',
  'shellfish',
] as const;

export const AI_SCREEN_DIETS = ['veg', 'eggetarian', 'jain'] as const;

export const AiConfidenceSchema = z.enum(['low', 'medium', 'high']);
export type AiConfidence = z.infer<typeof AiConfidenceSchema>;

export const AiDishFlagSchema = z.object({
  possible_allergens: z.array(z.enum(AI_SCREEN_ALLERGENS)).default([]),
  possible_diet_conflicts: z.array(z.enum(AI_SCREEN_DIETS)).default([]),
  confidence: AiConfidenceSchema,
  reason: z.string().min(1).max(280),
  injection_suspected: z.boolean().optional(),
  injection_reason: z.string().max(280).optional(),
});
export type AiDishFlag = z.infer<typeof AiDishFlagSchema>;

export const AiRestaurantFlagSchema = z.object({
  injection_suspected: z.boolean(),
  reason: z.string().min(1).max(280),
});
export type AiRestaurantFlag = z.infer<typeof AiRestaurantFlagSchema>;

export const AiFlagsFileSchema = z.object({
  schemaVersion: z.literal(1),
  model: z.string().min(1),
  generatedAt: z.string().min(1),
  restaurants: z.record(z.string(), AiRestaurantFlagSchema).default({}),
  dishes: z.record(z.string(), AiDishFlagSchema).default({}),
});
export type AiFlagsFile = z.infer<typeof AiFlagsFileSchema>;

export const EMPTY_AI_FLAGS: AiFlagsFile = {
  schemaVersion: 1,
  model: 'none',
  generatedAt: '',
  restaurants: {},
  dishes: {},
};
