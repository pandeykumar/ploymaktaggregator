import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createServer } from 'http';
import { config } from './config.js';
import { logger } from './logger.js';
import { pool } from './db/postgres.js';
import { redis } from './db/redis.js';
import { wsManager } from './websocket/server.js';
import { startMarketSync, stopMarketSync } from './services/markets.js';
import { authRouter } from './routes/auth.js';
import { marketsRouter } from './routes/markets.js';
import { ordersRouter } from './routes/orders.js';
import { accountRouter } from './routes/account.js';

const app = express();

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());

// Request logging
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info({
      method: req.method,
      url: req.url,
      status: res.statusCode,
      duration,
    }, 'Request completed');
  });
  next();
});

// Health check
app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    await redis.ping();
    res.json({ status: 'healthy' });
  } catch (err) {
    res.status(503).json({ status: 'unhealthy', error: (err as Error).message });
  }
});

// API routes
app.use('/api/auth', authRouter);
app.use('/api/markets', marketsRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/account', accountRouter);

// Error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error({ err }, 'Unhandled error');
  res.status(500).json({ error: 'Internal server error' });
});

// Create HTTP server
const server = createServer(app);

// Initialize WebSocket
wsManager.initialize(server);

// Graceful shutdown
async function shutdown() {
  logger.info('Shutting down...');

  stopMarketSync();
  wsManager.shutdown();

  server.close(() => {
    logger.info('HTTP server closed');
  });

  await pool.end();
  await redis.quit();

  logger.info('Shutdown complete');
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Start server
server.listen(config.port, () => {
  logger.info({ port: config.port }, 'Server started');

  // Start market sync
  startMarketSync(60000);
});
