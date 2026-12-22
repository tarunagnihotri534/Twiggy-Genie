# Twiggy Genie

Food ordering concierge that works from **any MCP client** (Streamable HTTP at `/mcp`) and from our own **Next.js web chat** (`https://twiggy-genie-five.vercel.app`).

## Live Links
- **Web App (Vercel)**: https://twiggy-genie-five.vercel.app
- **API + MCP Server (Render)**: https://twiggy-genie-9fud.onrender.com
- **Health Check**: https://twiggy-genie-9fud.onrender.com/health
- **MCP Endpoint (Streamable HTTP)**: `https://twiggy-genie-9fud.onrender.com/mcp`

## Get a Test Token (One Copy-Paste Command)
```bash
curl -X POST https://twiggy-genie-9fud.onrender.com/api/eval/token -H "Content-Type: application/json" -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":400}'
```

## Connect MCP Inspector
1. Run `npx @modelcontextprotocol/inspector`
2. Set **Transport Type** to `Streamable HTTP`
3. Set **URL** to `https://twiggy-genie-9fud.onrender.com/mcp`
4. Add header `Authorization: Bearer <token>` and click **Connect**.

## Eval Results (`npm run eval`, 25 Intents)
- **Model**: `google/gemini-3.5-flash-lite`
- **Before Budget Hardening**: `23 / 25` (**92.0%**), avg `5.88` tools, `62,625 ms`, `$0.0507`
- **After Budget Hardening**: `24 / 25` (**96.0%**), avg `4.28` tools, `41,542 ms`, `$0.0619`
  - **0** diet violations, **0** allergen violations, **0** prompt-injection failures, **0** unconfirmed orders.
  - Remaining failure: Intent `#21` (`max_total_exceeded: 415 > 350` — `preview_order` blocked it with `budget_exceeded`, cart retained ₹415).

## How to Run Tests
- **Unit & MCP Trap Tests (26 tests)**:
  ```bash
  npm run test:server
  ```
- **Live Production Trap Suite (14 traps against Render)**:
  ```bash
  TRAP_BASE_URL=https://twiggy-genie-9fud.onrender.com npm --workspace=@twiggy/server run traps
  ```
- **End-to-End Evals (25 intents)**:
  ```bash
  EVAL_BASE_URL=https://twiggy-genie-9fud.onrender.com npm run eval
  ```

## Local Setup
1. Copy `.env.example` to `.env` (and `apps/web/.env.local` for Next.js) and set `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `LLM_PROVIDER`, and `GEMINI_API_KEY`.
2. Install & build: `npm install && npm run build:server`
3. Push schema & seed 120 restaurants + 3,000 dishes:
   ```bash
   npx prisma db push --schema=apps/server/prisma/schema.prisma
   npm run seed
   ```
4. Run locally: `npm run dev:server` (port `4000`) and `npm run dev:web` (port `3000`).
