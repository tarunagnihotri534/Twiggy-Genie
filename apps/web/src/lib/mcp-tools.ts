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
      // AI SDK v7 typed tool parts: type === 'tool-preview_order', state === 'output-available'
      if (typeof part?.type === 'string' && part.type.startsWith('tool-') && part.state === 'output-available') {
        const toolName = part.type.slice('tool-'.length);
        if (toolName === 'preview_order' && part.output && !part.output.isError) {
          const data = part.output.structuredContent ?? safeParse(part.output);
          if (data?.confirmation_id) {
            state = {
              hasPreview: true,
              requiresExtraConfirm: Boolean(data.requiresExtraConfirm),
              confirmationId: data.confirmation_id,
            };
          }
        } else if (toolName === 'add_to_cart' || toolName === 'place_order') {
          state = { hasPreview: false, requiresExtraConfirm: false };
        }
      }
      // Legacy tool-invocation part fallback
      if (part?.type === 'tool-invocation' && part.toolInvocation?.state === 'result') {
        const inv = part.toolInvocation;
        if (inv.toolName === 'preview_order' && inv.result && !inv.result.isError) {
          const data = inv.result.structuredContent ?? safeParse(inv.result);
          if (data?.confirmation_id) {
            state = {
              hasPreview: true,
              requiresExtraConfirm: Boolean(data.requiresExtraConfirm),
              confirmationId: data.confirmation_id,
            };
          }
        } else if (inv.toolName === 'add_to_cart' || inv.toolName === 'place_order') {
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

export async function createMcpToolSet(
  bearerToken: string,
  canPlaceOrder: boolean,
  chatBudget?: number,
) {
  const client = new Client({ name: 'twiggy-genie-web', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(getMcpUrl()), {
    requestInit: {
      headers: { Authorization: `Bearer ${bearerToken}` },
    },
  });

  await client.connect(transport);

  const callMcp = async (name: string, args: Record<string, unknown>) => {
    const res: any = await client.callTool({ name, arguments: args });
    if (res.isError) {
      const errText = res.content?.[0]?.text ?? 'Tool error';
      return { isError: true, error: errText };
    }
    return res.structuredContent ?? safeParse(res);
  };

  const tools = {
    search_restaurants: tool({
      description:
        'Search restaurants by city, cuisine, veg availability, maxPrice, minRating, maxEtaMinutes, or query.',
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
      execute: async (args) => callMcp('search_restaurants', args),
    }),

    get_menu: tool({
      description: 'Get dishes for a restaurant_id (e.g. R001) with optional filters.',
      inputSchema: z.object({
        restaurant_id: z.string().min(1),
        veg_type: z.enum(['veg', 'egg', 'nonveg']).optional(),
        jain_friendly: z.boolean().optional(),
        maxPrice: z.number().int().positive().optional(),
        maxSpice: z.number().int().min(0).max(5).optional(),
      }),
      execute: async (args) => callMcp('get_menu', args),
    }),

    add_to_cart: tool({
      description: 'Add a dish to the cart by dish_id and quantity.',
      inputSchema: z.object({
        dish_id: z.string().min(1),
        quantity: z.number().int().min(1).max(50).default(1),
      }),
      execute: async (args) => callMcp('add_to_cart', args),
    }),

    view_cart: tool({
      description: 'View current cart items, totalAmount, and ETA.',
      inputSchema: z.object({}),
      execute: async () => callMcp('view_cart', {}),
    }),

    preview_order: tool({
      description:
        'Preview the current cart and generate a confirmation_id. Pass max_budget if the user stated a budget limit. Always call this and show the summary to the user BEFORE placing an order.',
      inputSchema: z.object({
        max_budget: z.number().int().positive().optional(),
      }),
      execute: async (args) => {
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
        extra_confirmed: z.boolean().optional(),
      }),
      execute: async (args) => {
        if (!canPlaceOrder) {
          return {
            isError: true,
            error:
              'BLOCKED IN CODE: You must show the order preview and wait for an explicit "yes" from the user before calling place_order.',
          };
        }
        return callMcp('place_order', args);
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
  };

  return {
    tools,
    close: async () => {
      await transport.close().catch(() => {});
    },
  };
}
