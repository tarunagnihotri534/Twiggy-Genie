# Twiggy Genie

Food ordering concierge that works from **any MCP client** (via Streamable HTTP at `/mcp`) and from our own **black-and-white Next.js web chat**.

## Stack
- **Backend & MCP**: Node.js, Express, TypeScript, Zod, Prisma, Supabase Postgres, `@modelcontextprotocol/sdk` (Streamable HTTP at `/mcp`)
- **Frontend**: Next.js 15, Tailwind CSS, Framer Motion, Vercel AI SDK (`gemini-3.5-flash-lite` or Groq `llama-3.3-70b-versatile`)
- **Hosting**: Render (API + MCP) · Vercel (Web)

## Live Links
- **API + MCP Server (Render)**: https://twiggy-genie-9fud.onrender.com
  - Health: https://twiggy-genie-9fud.onrender.com/health
  - MCP Endpoint (Streamable HTTP): `https://twiggy-genie-9fud.onrender.com/mcp`
- **Web App (Vercel)**: Deployed via Vercel (`apps/web`) — click **Visit** in your Vercel dashboard.

## Local Setup
1. Copy `.env.example` to `.env` (and `apps/web/.env.local` for Next.js) and fill in:
   - `DATABASE_URL` & `DIRECT_URL` (Supabase Postgres)
   - `JWT_SECRET`
   - `LLM_PROVIDER` (`gemini` or `groq`) + `GEMINI_API_KEY` (or `GROQ_API_KEY`)
2. Install & build:
   ```bash
   npm install
   npm run build:server
   ```
3. Push schema & seed the 120 restaurants + 3,000 dishes:
   ```bash
   npx prisma db push --schema=apps/server/prisma/schema.prisma
   npm run seed
   ```
4. Start servers:
   ```bash
   npm run dev:server   # API + MCP on http://localhost:4000
   npm run dev:web      # Web app on http://localhost:3000
   ```

## Get a Test Bearer Token (for MCP Inspector or API)
```bash
curl -X POST http://localhost:4000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":400}'
```
Connect **MCP Inspector** (`npx @modelcontextprotocol/inspector`) using **Streamable HTTP** to `http://localhost:4000/mcp` with header `Authorization: Bearer <token>`.

## Tests & Evals
- **Unit & Guardrail Tests**: `npm run test:server` (18/18 passing across Phases 1–4, including under/at/over budget)
- **End-to-End Evals (25 intents)**: `npm run eval`
  - **Model**: `google/gemini-3.5-flash-lite`
  - **Task Success**: **23 / 25 (92.0%)** (intents #7 and #13 now pass after server-side `budget_exceeded` enforcement; remaining 2 in rerun: #9 Gemini 15 RPM quota limit, #1 cart retained ₹816 after `budget_exceeded` block)
  - **Avg Tool Calls**: `5.24`
  - **Avg Latency**: `54,111 ms` (includes rate-limit retry backoffs)
  - **Est. Total Cost**: `$0.0492`
