import { Router } from 'express';
import { execSync } from 'child_process';
import { prisma } from '../lib/prisma';

export const healthRouter = Router();
export const readyRouter = Router();

let cachedCommit: string | null = null;
function getCommitHash(): string {
  if (process.env.RENDER_GIT_COMMIT) return process.env.RENDER_GIT_COMMIT.slice(0, 7);
  if (process.env.GIT_COMMIT) return process.env.GIT_COMMIT.slice(0, 7);
  if (cachedCommit) return cachedCommit;
  try {
    cachedCommit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
    return cachedCommit;
  } catch {
    return 'unknown';
  }
}

/**
 * Fast liveness probe (no database call).
 */
healthRouter.get('/', (_req, res) => {
  res.json({
    status: 'ok',
    version: '1.2.0',
    commit: getCommitHash(),
    timestamp: new Date().toISOString(),
  });
});

/**
 * Readiness probe (verifies database connectivity with a 3s timeout).
 */
readyRouter.get('/', async (_req, res) => {
  const version = '1.2.0';
  const commit = getCommitHash();
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('DB ready timeout')), 3000),
      ),
    ]);
    res.json({
      status: 'ok',
      database: 'connected',
      version,
      commit,
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      status: 'degraded',
      database: 'waking_up',
      version,
      commit,
      timestamp: new Date().toISOString(),
    });
  }
});
