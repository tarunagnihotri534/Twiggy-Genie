import express from 'express';
import cors, { CorsOptions } from 'cors';
import compression from 'compression';
import { authRouter } from './routes/auth';
import { healthRouter, readyRouter } from './routes/health';
import { commerceRouter } from './routes/commerce';
import { mcpRouter } from './mcp/server';

const DEFAULT_CORS_ORIGINS = [
  'https://twiggy-genie-five.vercel.app',
  'https://*.vercel.app',
  'http://localhost:3000',
];

function getAllowedOrigins(): string[] {
  const raw = process.env.CORS_ORIGINS;
  if (!raw || !raw.trim()) {
    return DEFAULT_CORS_ORIGINS;
  }
  return raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

function isOriginAllowed(origin: string, allowed: string[]): boolean {
  for (const pattern of allowed) {
    if (pattern === origin) return true;
    if (pattern === '*.vercel.app' || pattern === 'https://*.vercel.app') {
      if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) {
        return true;
      }
    }
  }
  return false;
}

export function createApp() {
  const app = express();
  const allowedOrigins = getAllowedOrigins();

  const corsOptions: CorsOptions = {
    origin(origin, callback) {
      // Allow requests without Origin (curl, server-to-server, MCP clients)
      if (!origin) {
        callback(null, true);
        return;
      }
      if (isOriginAllowed(origin, allowedOrigins)) {
        callback(null, true);
      } else {
        callback(new Error(`CORS blocked for origin: ${origin}`));
      }
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    optionsSuccessStatus: 204,
  };

  app.use(compression());
  app.use(cors(corsOptions));
  app.options('*', cors(corsOptions));
  app.use(express.json());

  app.use('/health', healthRouter);
  app.use('/ready', readyRouter);
  app.use('/api', authRouter);
  app.use('/api', commerceRouter);
  app.use(mcpRouter);

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
