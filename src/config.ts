import 'dotenv/config';

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),

  postgres: {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
    database: process.env.POSTGRES_DB || 'betting_aggregator',
    user: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD || 'postgres',
  },

  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
  },

  polymarket: {
    apiUrl: process.env.POLYMARKET_API_URL || 'http://localhost:3001',
    wsUrl: process.env.POLYMARKET_WS_URL || 'ws://localhost:3001',
  },

  auth: {
    challengeExpiryMs: 5 * 60 * 1000, // 5 minutes
    sessionExpiryMs: 24 * 60 * 60 * 1000, // 24 hours
  },

  trading: {
    priceTolerance: 0.01, // 1% price tolerance for requotes
  },
};
