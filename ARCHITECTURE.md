# Twiggy Genie — Architecture

## System Overview

```
┌─────────────────────────┐         HTTP / SSE          ┌──────────────────────────────┐
│   Next.js Web App       │ ──────────────────────────► │  Express API + MCP Server    │
│   (Vercel)              │   POST /api/chat            │  (Render)                    │
│                         │   Authorization: Bearer JWT │                              │
│  • Vercel AI SDK        │                             │  • /api/auth/* & /eval/token │
│  • Monochrome UI        │ ◄────────────────────────── │  • /api/restaurants, /cart   │
│  • Framer Motion        │   Streamable HTTP (/mcp)    │  • /api/orders               │
│  • Web Speech API       │                             │  • /mcp (8 MCP tools)        │
└─────────────────────────┘                             └──────────────┬───────────────┘
                                                                       │ Prisma ORM
                                                                       ▼
                                                        ┌──────────────────────────────┐
                                                        │   Supabase Postgres          │
                                                        │   • 120 Restaurants (R001-120)│
                                                        │   • 3,000 Dishes (D0001-3000)│
                                                        │   • Users, Carts, Orders     │
                                                        │   • OrderConfirmations       │
                                                        └──────────────────────────────┘
```

## Key Design Decisions

1. **Zero Direct DB Access from the Web App**
   The Next.js `/api/chat` route connects exclusively to `/mcp` using `@modelcontextprotocol/sdk`'s `StreamableHTTPClientTransport` with the user's JWT bearer token. All reads and writes pass through the same MCP tools available to external clients and MCP Inspector.

2. **Shared Guardrails in Server Code**
   `packages/shared/src/guardrails.ts` is used by `apps/server/src/services/commerce.ts`, which backs both REST endpoints and MCP tools:
   - **Allergen & Diet Enforcement**: Checked at `addToCart`, and re-checked at `previewOrder` and `placeOrder`.
   - **Server-Side Confirmation Contract**: `previewOrder` generates a single-use, 10-minute TTL `OrderConfirmation` tied to `userId` and the SHA-256 `cartSnapshotHash`. Any cart mutation invalidates it.
   - **₹2,000+ High-Value Gate**: Totals above ₹2,000 set `requiresExtraConfirm: true` and are rejected by `placeOrder` unless `extra_confirmed: true` is passed.
   - **Untrusted Data Isolation**: Restaurant descriptions and dish names are sanitized via `sanitizeUntrustedText()` before leaving the server.

3. **Code-Enforced Chat Confirmation**
   In `apps/web/src/app/api/chat/route.ts`, `place_order` is blocked in TypeScript code unless a valid `preview_order` exists in the message history AND the user's latest message passes `isExplicitYes()`.

4. **Elapsed-Time Order Lifecycle & ETA**
   - `ETA = prep_minutes + max(5, round((haversineKm / 24) * 60))`
   - Order status (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`) is computed dynamically from `placedAt` and `etaMinutes`.
