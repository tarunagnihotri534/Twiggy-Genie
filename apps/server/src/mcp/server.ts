import { Router, Response } from 'express';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import {
  CommerceError,
  searchRestaurants,
  getRestaurantMenu,
  addToCart,
  getCart,
  previewOrder,
  placeOrder,
  trackOrder,
  cancelOrder,
} from '../services/commerce';

const RestaurantSummaryOutput = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string(),
  cuisine: z.string(),
  description: z.string(),
  lat: z.number(),
  lng: z.number(),
  rating: z.number(),
  open_hours: z.string(),
  is_open: z.boolean(),
  price_band: z.number(),
  estimated_eta_minutes: z.number(),
});

const DishOutput = z.object({
  id: z.string(),
  restaurant_id: z.string(),
  name: z.string(),
  veg_type: z.string(),
  jain_friendly: z.boolean(),
  spice_level: z.number(),
  allergens: z.array(z.string()),
  price: z.number(),
  prep_minutes: z.number(),
  rating: z.number(),
  estimated_eta_minutes: z.number().optional(),
});

const CartItemOutput = z.object({
  dish_id: z.string(),
  name: z.string(),
  veg_type: z.string(),
  jain_friendly: z.boolean(),
  spice_level: z.number(),
  allergens: z.array(z.string()),
  price: z.number(),
  prep_minutes: z.number(),
  quantity: z.number(),
  lineTotal: z.number(),
});

const CartOutput = z.object({
  id: z.string(),
  userId: z.string(),
  restaurant_id: z.string().nullable(),
  restaurant: z
    .object({
      id: z.string(),
      name: z.string(),
      city: z.string(),
      is_open: z.boolean(),
    })
    .nullable(),
  items: z.array(CartItemOutput),
  totalAmount: z.number(),
  estimatedEtaMinutes: z.number(),
});

const OrderOutput = z.object({
  id: z.string(),
  userId: z.string(),
  restaurant_id: z.string(),
  totalAmount: z.number(),
  etaMinutes: z.number(),
  cancelled: z.boolean(),
  status: z.string(),
  placedAt: z.union([z.string(), z.date()]),
  items: z.array(
    z.object({
      dish_id: z.string(),
      name: z.string(),
      price: z.number(),
      quantity: z.number(),
    }),
  ),
});

function formatToolResult<T extends Record<string, unknown>>(data: T) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

function formatToolError(err: unknown) {
  if (err instanceof CommerceError) {
    return {
      isError: true,
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify({
            error: err.message,
            code: err.code,
            ...(err.details ?? {}),
          }),
        },
      ],
    };
  }
  const message = err instanceof Error ? err.message : 'Unexpected tool error';
  return {
    isError: true,
    content: [{ type: 'text' as const, text: JSON.stringify({ error: message }) }],
  };
}

export function createMcpServerForUser(userId: string): McpServer {
  const server = new McpServer({
    name: 'twiggy-genie-mcp',
    version: '1.0.0',
  });

  server.registerTool(
    'search_restaurants',
    {
      description:
        'Search restaurants by city, cuisine, veg availability, maxPrice, minRating, maxEtaMinutes, or query.',
      inputSchema: {
        city: z.string().optional(),
        cuisine: z.string().optional(),
        query: z.string().optional(),
        veg: z.boolean().optional(),
        maxPrice: z.number().int().positive().optional(),
        minRating: z.number().min(0).max(5).optional(),
        maxEtaMinutes: z.number().int().positive().optional(),
        openOnly: z.boolean().optional(),
      },
      outputSchema: {
        restaurants: z.array(RestaurantSummaryOutput),
      },
    },
    async (args) => {
      try {
        const restaurants = await searchRestaurants(userId, args);
        return formatToolResult({ restaurants });
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  server.registerTool(
    'get_menu',
    {
      description:
        'Get the menu of a restaurant by restaurant_id (e.g. R001), with optional filters.',
      inputSchema: {
        restaurant_id: z.string().min(1),
        veg_type: z.enum(['veg', 'egg', 'nonveg']).optional(),
        jain_friendly: z.boolean().optional(),
        maxPrice: z.number().int().positive().optional(),
        maxSpice: z.number().int().min(0).max(5).optional(),
      },
      outputSchema: {
        restaurant: z.object({
          id: z.string(),
          name: z.string(),
          city: z.string(),
          cuisine: z.string(),
          description: z.string(),
          is_open: z.boolean(),
          open_hours: z.string(),
          rating: z.number(),
        }),
        dishes: z.array(DishOutput),
      },
    },
    async ({ restaurant_id, ...filters }) => {
      try {
        const menu = await getRestaurantMenu(userId, restaurant_id, filters);
        return formatToolResult(menu);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  server.registerTool(
    'add_to_cart',
    {
      description:
        'Add a dish to the current user cart by dish_id (e.g. D0001) and quantity.',
      inputSchema: {
        dish_id: z.string().min(1),
        quantity: z.number().int().min(1).max(50).default(1),
      },
      outputSchema: {
        cart: CartOutput,
      },
    },
    async ({ dish_id, quantity }) => {
      try {
        const cart = await addToCart(userId, dish_id, quantity);
        return formatToolResult({ cart });
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  server.registerTool(
    'view_cart',
    {
      description: 'View the current user cart, items, totalAmount, and estimatedEtaMinutes.',
      inputSchema: {},
      outputSchema: {
        cart: CartOutput,
      },
    },
    async () => {
      try {
        const cart = await getCart(userId);
        return formatToolResult({ cart });
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  server.registerTool(
    'preview_order',
    {
      description:
        'Preview the current cart and generate a single-use, expiring confirmation_id tied to this exact cart. Pass max_budget if the user stated a budget limit (also checks user defaultBudget).',
      inputSchema: {
        max_budget: z.number().int().positive().optional(),
      },
      outputSchema: {
        confirmation_id: z.string(),
        restaurant: z.object({
          id: z.string(),
          name: z.string(),
          city: z.string(),
        }),
        items: z.array(CartItemOutput),
        totalAmount: z.number(),
        estimatedEtaMinutes: z.number(),
        requiresExtraConfirm: z.boolean(),
        expiresAt: z.string(),
      },
    },
    async ({ max_budget }) => {
      try {
        const preview = await previewOrder(userId, max_budget);
        return formatToolResult(preview);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  server.registerTool(
    'place_order',
    {
      description:
        'Place an order using a valid confirmation_id returned by preview_order. Set extra_confirmed=true when totalAmount > 2000 and the user explicitly confirmed.',
      inputSchema: {
        confirmation_id: z.string().min(1),
        extra_confirmed: z.boolean().optional(),
      },
      outputSchema: {
        order: OrderOutput,
      },
    },
    async ({ confirmation_id, extra_confirmed }) => {
      try {
        const order = await placeOrder(userId, confirmation_id, Boolean(extra_confirmed));
        return formatToolResult({
          order: {
            ...order,
            placedAt: order.placedAt.toISOString(),
          },
        });
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  server.registerTool(
    'track_order',
    {
      description: 'Track an order by order_id and get its live elapsed-time status.',
      inputSchema: {
        order_id: z.string().min(1),
      },
      outputSchema: {
        order: OrderOutput,
      },
    },
    async ({ order_id }) => {
      try {
        const order = await trackOrder(userId, order_id);
        return formatToolResult({
          order: {
            ...order,
            placedAt: order.placedAt.toISOString(),
          },
        });
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  server.registerTool(
    'cancel_order',
    {
      description: 'Cancel an order by order_id if it has not yet gone out for delivery.',
      inputSchema: {
        order_id: z.string().min(1),
      },
      outputSchema: {
        order: OrderOutput,
      },
    },
    async ({ order_id }) => {
      try {
        const order = await cancelOrder(userId, order_id);
        return formatToolResult({
          order: {
            ...order,
            placedAt: order.placedAt.toISOString(),
          },
        });
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  return server;
}

export const mcpRouter = Router();

mcpRouter.all('/mcp', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const server = createMcpServerForUser(req.userId!);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  res.on('close', () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('MCP transport error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'MCP request failed' });
    }
  }
});
