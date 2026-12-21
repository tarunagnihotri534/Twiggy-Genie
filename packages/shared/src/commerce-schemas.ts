import { z } from 'zod';
import { VegTypeSchema } from './schemas';

export const OrderStatusSchema = z.enum([
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
]);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

export const SearchRestaurantsQuerySchema = z.object({
  city: z.string().optional(),
  cuisine: z.string().optional(),
  query: z.string().optional(),
  veg: z.coerce.boolean().optional(),
  maxPrice: z.coerce.number().int().positive().optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  maxEtaMinutes: z.coerce.number().int().positive().optional(),
  openOnly: z.coerce.boolean().optional(),
});
export type SearchRestaurantsQuery = z.infer<typeof SearchRestaurantsQuerySchema>;

export const GetMenuQuerySchema = z.object({
  veg_type: VegTypeSchema.optional(),
  jain_friendly: z.coerce.boolean().optional(),
  maxPrice: z.coerce.number().int().positive().optional(),
  maxSpice: z.coerce.number().int().min(0).max(5).optional(),
});
export type GetMenuQuery = z.infer<typeof GetMenuQuerySchema>;

export const AddToCartSchema = z.object({
  dish_id: z.string().min(1),
  quantity: z.number().int().min(1).max(50).default(1),
});
export type AddToCartInput = z.infer<typeof AddToCartSchema>;

export const UpdateCartItemSchema = z.object({
  quantity: z.number().int().min(0).max(50),
});
export type UpdateCartItemInput = z.infer<typeof UpdateCartItemSchema>;
