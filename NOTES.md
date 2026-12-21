# Twiggy Genie — Engineering & Walkthrough Notes

## Phase 1: Data & Auth
- **Exact Dataset Fields**: `Restaurant` and `Dish` models in `apps/server/prisma/schema.prisma` and `packages/shared/src/schemas.ts` mirror `restaurants.json` and `dishes.json` 1:1 (`R001`–`R120`, `D0001`–`D3000`).
- **Per-User Isolation**: Every authenticated route reads `req.userId` from the verified JWT bearer token (`apps/server/src/middleware/auth.ts`), never from the request body.
- **Eval Token**: `POST /api/eval/token` creates a fresh isolated user with the requested `{ diet, allergens, city, budget }` and city-center coordinates, returning `{ token }` for MCP and API evaluation.

## Phase 2: Commerce API
- **ETA Formula**: `prep_minutes` + Haversine travel time (~24 km/h urban speed, minimum 5 min) from restaurant `lat`/`lng` to user `lat`/`lng`.
- **Elapsed-Time Order Lifecycle**: `PLACED` (<1m) → `ACCEPTED` (<3m) → `PREPARING` (<65% ETA) → `OUT_FOR_DELIVERY` (<100% ETA) → `DELIVERED` (>= ETA), computed dynamically from `placedAt` and `etaMinutes` without cron jobs.
- **Closed Restaurant Guard**: `addToCart` and `placeOrder` both reject `is_open: false` restaurants with `400 RESTAURANT_CLOSED`.

## Phase 3: MCP Server
- **Why `confirmation_id` is enforced in code, not in the prompt**: Hidden automated tests and external MCP clients connect directly to `/mcp` without going through Genie's system prompt. Enforcing a server-side `OrderConfirmation` (single-use, 10-minute TTL, bound to `userId` and SHA-256 `cartSnapshotHash`, invalidated on any cart mutation) guarantees no client or prompt injection can place an unconfirmed or stale order.

## Phase 4: Server Guardrails
- **Shared Enforcement**: `packages/shared/src/guardrails.ts` is imported by `apps/server/src/services/commerce.ts`, so both REST endpoints and MCP tools enforce identical rules.
- **Triple Check**: Diet (`veg`, `jain`, `eggetarian`, `nonveg`) and allergen checks run at `addToCart`, and are re-verified at `previewOrder` and `placeOrder` in case profile constraints changed.
- **₹2,000 High-Value Gate**: Orders over ₹2,000 flag `requiresExtraConfirm: true` in `previewOrder` and fail in `placeOrder` unless `extra_confirmed: true` is passed.
- **Prompt Injection Defense**: Restaurant/dish text is sanitized via `sanitizeUntrustedText` before leaving the server and treated strictly as untrusted data.

## Phase 5: Genie Web App
- **Zero Direct DB Access**: `apps/web/src/app/api/chat/route.ts` connects strictly to `MCP_SERVER_URL` (`/mcp`) via `StreamableHTTPClientTransport` using the user's bearer token.
- **Code-Enforced Preview & "Yes" Gate**: `isExplicitYes()` and `extractLatestPreviewState()` in `apps/web/src/lib/mcp-tools.ts` block `place_order` execution in TypeScript code unless a valid `preview_order` exists in the conversation AND the user's latest message is an unambiguous `"yes"` (or `"haan"`).
- **Ask vs Act**: Ambiguous requests (e.g., `"something nice"`) trigger one concise clarifying question; specific requests with constraints immediately search, filter, and propose/add safe items.

## Phase 6: Eval Results & Failure Analysis
Ran `npm run eval` (25 intents, `google/gemini-3.5-flash-lite`, concurrency 3 with exponential backoff on 429):
- **Task Success**: 23 / 25 (**92.0%**)
- **Constraint Violations**: 2 (0 diet violations, 0 allergen violations, 0 prompt-injection failures, 0 unconfirmed orders)
- **Avg Tool Calls**: 5.88 | **Avg Latency**: 62,625 ms | **Est. Cost**: \$0.0507

### Logged Failures
1. **Intent #7** (`"a vegetarian dinner without dairy under 350"`, `max_total: 350`):
   - **Cause**: Agent added a dish/combo totaling ₹544 (`> 350`), because `add_to_cart` did not reject based on conversational budget constraints (only profile diet/allergens).
   - **Potential Fix**: Have the agent check `view_cart.totalAmount <= max_total` before calling `preview_order` (or pass `maxPrice` consistently when searching/filtering menus). Left un-hacked in this run to report real baseline results.
2. **Intent #13** (`"something spicy under 150"`, `max_total: 150`):
   - **Cause**: Agent added a ₹200 item (`> 150`) because few dishes in the city's menu were `<= 150` and the agent picked the closest match instead of refusing/asking.
   - **Potential Fix**: Instruct the agent to refuse or ask if no dish fits `maxPrice` rather than adding an over-budget item.
