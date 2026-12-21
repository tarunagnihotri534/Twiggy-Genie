import express from 'express';
import cors from 'cors';
import { authRouter } from './routes/auth';
import { healthRouter } from './routes/health';
import { commerceRouter } from './routes/commerce';
import { mcpRouter } from './mcp/server';

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.use('/health', healthRouter);
  app.use('/api', authRouter);
  app.use('/api', commerceRouter);
  app.use(mcpRouter);

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
