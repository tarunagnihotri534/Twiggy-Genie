import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { tool } from 'ai';
import { z } from 'zod';

function getMcpUrl(): string {
  const raw = process.env.MCP_SERVER_URL?.trim().replace(/^["']|["']$/g, '');
  if (raw) return raw;
  if (process.env.NODE_ENV !== 'production') {
    return 'http://localhost:4000/mcp';
  }
  console.error(
    '[Twiggy Genie] MCP_SERVER_URL is missing! Set MCP_SERVER_URL in Vercel Environment Variables and redeploy.',
  );
  throw new Error('MCP_SERVER_URL is not configured');
}

const YES_PATTERNS = [
  /^\s*(yes|yep|yeah|yup|sure|ok|okay|confirm|confirmed|go ahead|place it|place order|do it|haan|haanji|ha|theek hai|kar do)\s*[!.]*\s*$/i,
  /\b(yes,?\s*(please|confirm|place|go ahead|order))\b/i,
  /\b(haan,?\s*(kar do|place|order|theek))\b/i,
];

/**
 * Code-enforced check: only treat clear, unambiguous affirmative replies as "yes".
 * Never treats ambiguous replies ("maybe", "looks okay?", "what about...") as yes.
 */
export function isExplicitYes(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.includes('?')) return false;
  return YES_PATTERNS.some((re) => re.test(trimmed));
}

export interface PreviewState {
  hasPreview: boolean;
  requiresExtraConfirm: boolean;
  confirmationId?: string;
}

export function extractLatestPreviewState(messages: any[]): PreviewState {
  let state: PreviewState = { hasPreview: false, requiresExtraConfirm: false };

  for (const msg of messages) {
    const parts = Array.isArray(msg.parts) ? msg.parts : [];
    for (const part of parts) {
      if (typeof part?.type === 'string' && part.type.startsWith('tool-') && part.state === 'output-available') {
        const toolName = part.type.slice('tool-'.length);
        if (toolName === 'preview_order' && part.output && !part.output.isError) {
          const data = part.output.structuredContent ?? safeParse(part.output);
          if (data?.confirmation_id) {
            state = {
              hasPreview: true,
              requiresExtraConfirm: Boolean(
                data.requires_high_value_confirmation ?? data.requiresExtraConfirm,
              ),
              confirmationId: data.confirmation_id,
            };
          }
        } else if (
          toolName === 'add_to_cart' ||
          toolName === 'update_cart_item' ||
          toolName === 'remove_from_cart' ||
          toolName === 'clear_cart' ||
          toolName === 'apply_coupon' ||
          toolName === 'remove_coupon' ||
          toolName === 'reorder_from_past' ||
          (toolName === 'place_order' && !part.output?.isError)
        ) {
          state = { hasPreview: false, requiresExtraConfirm: false };
        }
      }
      if (part?.type === 'tool-invocation' && part.toolInvocation?.state === 'result') {
        const inv = part.toolInvocation;
        if (inv.toolName === 'preview_order' && inv.result && !inv.result.isError) {
          const data = inv.result.structuredContent ?? safeParse(inv.result);
          if (data?.confirmation_id) {
            state = {
              hasPreview: true,
              requiresExtraConfirm: Boolean(
                data.requires_high_value_confirmation ?? data.requiresExtraConfirm,
              ),
              confirmationId: data.confirmation_id,
            };
          }
        } else if (
          inv.toolName === 'add_to_cart' ||
          inv.toolName === 'update_cart_item' ||
          inv.toolName === 'remove_from_cart' ||
          inv.toolName === 'clear_cart' ||
          inv.toolName === 'apply_coupon' ||
          inv.toolName === 'remove_coupon' ||
          inv.toolName === 'reorder_from_past' ||
          (inv.toolName === 'place_order' && !inv.result?.isError)
        ) {
          state = { hasPreview: false, requiresExtraConfirm: false };
        }
      }
    }
  }

  return state;
}

function safeParse(result: any) {
  try {
    if (typeof result === 'string') return JSON.parse(result);
    if (result?.content?.[0]?.text) return JSON.parse(result.content[0].text);
  } catch {
    // ignore
  }
  return result;
}

export function extractBudgetFromMessages(messages: any[]): number | undefined {
  let latestBudget: number | undefined;
  const patterns = [
    /(?:under|below|within|max(?:imum)?|budget(?:\s+of)?|upto|up\s+to)\s*(?:₹|rs\.?|inr)?\s*(\d{2,5})/i,
    /(?:₹|rs\.?)\s*(\d{2,5})\s*(?:se\s+kam|ke\s+andar|budget|max)/i,
    /(\d{2,5})\s*(?:rupees|rs|₹)?\s*(?:se\s+kam|ke\s+andar)/i,
  ];
  for (const msg of messages) {
    if (msg?.role !== 'user') continue;
    const text =
      typeof msg.content === 'string'
        ? msg.content
        : Array.isArray(msg.parts)
          ? msg.parts
              .filter((p: any) => p.type === 'text')
              .map((p: any) => p.text)
              .join(' ')
          : '';
    for (const re of patterns) {
      const m = re.exec(text);
      if (m) {
        const val = Number(m[1]);
        if (Number.isFinite(val) && val > 0) {
          latestBudget = val;
        }
      }
    }
  }
  return latestBudget;
}

export function formatFriendlyToolError(rawError: any): {
  code?: string;
  message: string;
  canRefreshPreview?: boolean;
  total?: number;
  limit?: number;
  clearAndAdd?: {
    dishId: string;
    dishName: string;
    quantity: number;
    currentRestaurant?: string;
    newRestaurant?: string;
  };
} {
  const parsed = safeParse(rawError);
  const code = parsed?.code;
  switch (code) {
    case 'different_restaurant_cart': {
      const cur = parsed?.current_restaurant?.name ?? 'another restaurant';
      const next = parsed?.new_restaurant?.name ?? 'this restaurant';
      const dish = parsed?.requested_dish;
      return {
        code,
        message: `Your cart has items from ${cur}. Start a new cart with ${next}?`,
        clearAndAdd: dish?.id
          ? {
              dishId: dish.id,
              dishName: dish.name ?? dish.id,
              quantity: dish.quantity ?? 1,
              currentRestaurant: cur,
              newRestaurant: next,
            }
          : undefined,
      };
    }
    case 'cart_conflict':
      return {
        code,
        message: 'Your cart was updated elsewhere. Refreshing the latest cart.',
      };
    case 'invalid_quantity':
      return {
        code,
        message: parsed?.error ?? 'Quantity must be between 1 and 20 (or 0 to remove).',
      };
    case 'cart_change_failed':
      return {
        code,
        message: 'Could not preview because the last cart update failed.',
      };
    case 'confirmation_expired':
      return {
        code,
        message: 'Your confirmation expired. Want me to refresh the preview?',
        canRefreshPreview: true,
      };
    case 'confirmation_invalid':
      return {
        code,
        message:
          'Your confirmation is no longer valid (cart changed or already used). Tap below to refresh the preview.',
        canRefreshPreview: true,
      };
    case 'confirmation_required_high_value':
      return {
        code,
        message: `Order total exceeds ₹2,000. Please confirm explicitly that you want to place this high-value order.`,
        canRefreshPreview: false,
      };
    case 'budget_exceeded':
      return {
        code,
        message: `Cart total ₹${parsed.total} exceeds your ₹${parsed.limit} budget. Try a cheaper swap or adjust your budget.`,
        total: parsed.total,
        limit: parsed.limit,
      };
    case 'allergen_blocked':
      return {
        code,
        message: parsed.error ?? 'Blocked due to your allergen profile.',
      };
    case 'diet_violation':
      return {
        code,
        message: parsed.error ?? 'Blocked because it violates your diet preference.',
      };
    case 'restaurant_closed':
      return {
        code,
        message: parsed.error ?? 'This restaurant is currently closed.',
      };
    default:
      return {
        code,
        message:
          typeof parsed?.error === 'string'
            ? parsed.error
            : typeof rawError === 'string'
              ? rawError
              : 'Something went wrong with this step.',
      };
  }
}

export async function createMcpToolSet(
  bearerToken: string,
  canPlaceOrder: boolean,
  chatBudget?: number,
  previewConfirmationId?: string,
) {
  const client = new Client({ name: 'twiggy-genie-web', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(getMcpUrl()), {
    requestInit: {
      headers: { Authorization: `Bearer ${bearerToken}` },
    },
  });

  await client.connect(transport);

  const turnCache = new Map<string, any>();
  let lastCartChangeFailed = false;

  const stableKey = (name: string, args: Record<string, unknown>) => {
    const sorted = Object.keys(args)
      .sort()
      .reduce<Record<string, unknown>>((acc, k) => {
        if (args[k] !== undefined) acc[k] = args[k];
        return acc;
      }, {});
    return `${name}:${JSON.stringify(sorted)}`;
  };

  const callMcp = async (name: string, args: Record<string, unknown>) => {
    const cacheable = name === 'search_restaurants' || name === 'get_menu' || name === 'view_cart';
    const cacheKey = cacheable ? stableKey(name, args) : '';
    if (cacheable && turnCache.has(cacheKey)) {
      return turnCache.get(cacheKey);
    }
    if (
      name === 'add_to_cart' ||
      name === 'update_cart_item' ||
      name === 'remove_from_cart' ||
      name === 'clear_cart' ||
      name === 'apply_coupon' ||
      name === 'remove_coupon' ||
      name === 'reorder_from_past' ||
      name === 'place_order'
    ) {
      turnCache.clear();
    }

    const t0 = Date.now();
    const res: any = await client.callTool({ name, arguments: args });
    const latencyMs = Date.now() - t0;
    console.log(JSON.stringify({ event: 'web_mcp_call', tool: name, latencyMs, isError: Boolean(res.isError) }));

    const isCartMutator =
      name === 'add_to_cart' ||
      name === 'update_cart_item' ||
      name === 'remove_from_cart' ||
      name === 'clear_cart';

    if (res.isError) {
      if (isCartMutator) lastCartChangeFailed = true;
      const errText = res.content?.[0]?.text ?? 'Tool error';
      const parsed = safeParse(errText);
      return {
        isError: true,
        code: parsed?.code,
        error: parsed?.error ?? errText,
        ...(parsed && typeof parsed === 'object' ? parsed : {}),
      };
    }
    if (isCartMutator) lastCartChangeFailed = false;
    const out = res.structuredContent ?? safeParse(res);
    if (cacheable) {
      turnCache.set(cacheKey, out);
    }
    return out;
  };

  const tools = {
    search_restaurants: tool({
      description: 'Search restaurants (top 5).',
      inputSchema: z.object({
        city: z.string().optional(),
        cuisine: z.string().optional(),
        query: z.string().optional(),
        veg: z.boolean().optional(),
        maxPrice: z.number().int().positive().optional(),
        minRating: z.number().min(0).max(5).optional(),
        maxEtaMinutes: z.number().int().positive().optional(),
        openOnly: z.boolean().optional(),
      }),
      execute: async (args) => {
        const effectiveMaxPrice =
          chatBudget && args.maxPrice
            ? Math.min(chatBudget, args.maxPrice)
            : (args.maxPrice ?? chatBudget);
        const raw = await callMcp('search_restaurants', {
          ...args,
          ...(effectiveMaxPrice ? { maxPrice: effectiveMaxPrice } : {}),
        });
        if (raw?.isError || !Array.isArray(raw?.restaurants)) return raw;
        return {
          restaurants: raw.restaurants.slice(0, 5).map((r: any) => ({
            id: r.id,
            name: r.name,
            cuisine: r.cuisine,
            rating: r.rating,
            is_open: r.is_open,
            eta: r.estimated_eta_minutes,
            safe_dishes_count: r.safe_dishes_count,
          })),
          hidden_summary: raw.hidden_summary,
        };
      },
    }),

    get_menu: tool({
      description: 'Get menu dishes (top 10) for restaurant_id.',
      inputSchema: z.object({
        restaurant_id: z.string().min(1),
        veg_type: z.enum(['veg', 'egg', 'nonveg']).optional(),
        jain_friendly: z.boolean().optional(),
        maxPrice: z.number().int().positive().optional(),
        maxSpice: z.number().int().min(0).max(5).optional(),
      }),
      execute: async (args) => {
        const effectiveMaxPrice =
          chatBudget && args.maxPrice
            ? Math.min(chatBudget, args.maxPrice)
            : (args.maxPrice ?? chatBudget);
        const raw = await callMcp('get_menu', {
          ...args,
          ...(effectiveMaxPrice ? { maxPrice: effectiveMaxPrice } : {}),
        });
        if (raw?.isError || !Array.isArray(raw?.dishes)) return raw;
        const safe = raw.dishes.filter((d: any) => !d.blocked_reason);
        const blocked = raw.dishes.filter((d: any) => Boolean(d.blocked_reason));
        const compactDishes = [...safe.slice(0, 8), ...blocked.slice(0, 2)].slice(0, 10);
        return {
          restaurant: raw.restaurant
            ? { id: raw.restaurant.id, name: raw.restaurant.name, is_open: raw.restaurant.is_open }
            : undefined,
          dishes: compactDishes,
          hidden_summary: raw.hidden_summary,
        };
      },
    }),

    add_to_cart: tool({
      description:
        'Add a dish to the cart by dish_id and quantity. Keep quantity=1 unless the user explicitly asked for more.',
      inputSchema: z.object({
        dish_id: z.string().min(1),
        quantity: z.number().int().min(1).max(20).default(1),
      }),
      execute: async (args) => callMcp('add_to_cart', args),
    }),

    view_cart: tool({
      description: 'View current cart items, totalAmount, and ETA.',
      inputSchema: z.object({}),
      execute: async () => callMcp('view_cart', {}),
    }),

    update_cart_item: tool({
      description:
        'Set quantity of a dish already in the cart (1-20, or 0 to remove). Use for "make it two" etc.',
      inputSchema: z.object({
        dish_id: z.string().min(1),
        quantity: z.number().int().min(0).max(20),
      }),
      execute: async (args) => callMcp('update_cart_item', args),
    }),

    remove_from_cart: tool({
      description: 'Remove a specific dish from the cart by dish_id.',
      inputSchema: z.object({
        dish_id: z.string().min(1),
      }),
      execute: async (args) => callMcp('remove_from_cart', args),
    }),

    clear_cart: tool({
      description: 'Clear all items and any coupon from the cart ("start over").',
      inputSchema: z.object({}),
      execute: async () => callMcp('clear_cart', {}),
    }),

    apply_coupon: tool({
      description: 'Apply and validate a coupon code on the cart.',
      inputSchema: z.object({
        coupon_code: z.string().min(1).max(32),
      }),
      execute: async (args) => callMcp('apply_coupon', args),
    }),

    remove_coupon: tool({
      description: 'Remove the currently applied coupon from the cart.',
      inputSchema: z.object({}),
      execute: async () => callMcp('remove_coupon', {}),
    }),

    preview_order: tool({
      description:
        'Preview the current cart and generate a confirmation_id. Pass max_budget if the user stated a budget limit, and optional coupon_code if the user applied a coupon. Always call this and show the summary to the user BEFORE placing an order.',
      inputSchema: z.object({
        max_budget: z.number().int().positive().optional(),
        coupon_code: z.string().max(32).optional(),
      }),
      execute: async (args) => {
        if (lastCartChangeFailed) {
          return {
            isError: true,
            code: 'cart_change_failed',
            error:
              'Cannot preview order because the last add_to_cart failed. Ask the user how to proceed.',
          };
        }
        const stricterBudget =
          chatBudget && args.max_budget
            ? Math.min(chatBudget, args.max_budget)
            : (chatBudget ?? args.max_budget);
        return callMcp('preview_order', {
          ...(stricterBudget ? { max_budget: stricterBudget } : {}),
        });
      },
    }),

    place_order: tool({
      description:
        'Place the order using confirmation_id from preview_order. ONLY allowed after the user explicitly says yes.',
      inputSchema: z.object({
        confirmation_id: z.string().min(1),
        high_value_confirmed: z.boolean().optional(),
        extra_confirmed: z.boolean().optional(),
      }),
      execute: async (args) => {
        if (!canPlaceOrder) {
          return {
            isError: true,
            code: 'confirmation_required',
            error:
              'Please review the cart preview and reply "yes" before placing the order.',
          };
        }
        return callMcp('place_order', {
          ...args,
          confirmation_id: args.confirmation_id || previewConfirmationId || '',
        });
      },
    }),

    track_order: tool({
      description: 'Track an order by order_id.',
      inputSchema: z.object({
        order_id: z.string().min(1),
      }),
      execute: async (args) => callMcp('track_order', args),
    }),

    cancel_order: tool({
      description: 'Cancel an order by order_id.',
      inputSchema: z.object({
        order_id: z.string().min(1),
      }),
      execute: async (args) => callMcp('cancel_order', args),
    }),

    get_suggestions: tool({
      description:
        'Get up to 5 time-of-day and weather-aware dish suggestions filtered by user profile.',
      inputSchema: z.object({
        city: z.string().optional(),
        max_budget: z.number().positive().optional(),
      }),
      execute: async (args) => {
        const effectiveMaxBudget =
          chatBudget && args.max_budget
            ? Math.min(chatBudget, args.max_budget)
            : (args.max_budget ?? chatBudget);
        return callMcp('get_suggestions', {
          ...(args.city ? { city: args.city } : {}),
          ...(effectiveMaxBudget ? { max_budget: effectiveMaxBudget } : {}),
        });
      },
    }),

    get_usual_orders: tool({
      description:
        'Get up to 3 of the user’s most frequent or recent non-cancelled past orders.',
      inputSchema: z.object({}),
      execute: async () => callMcp('get_usual_orders', {}),
    }),

    reorder_from_past: tool({
      description:
        'Rebuild the cart from a past order_id, re-running all allergen, diet, budget, and restaurant checks. Never places the order.',
      inputSchema: z.object({
        order_id: z.string().min(1),
      }),
      execute: async (args) => callMcp('reorder_from_past', args),
    }),
  };

  return {
    tools,
    callMcpDirect: callMcp,
    close: async () => {
      await transport.close().catch(() => {});
    },
  };
}
