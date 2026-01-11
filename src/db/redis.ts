import Redis from 'ioredis';
import { config } from '../config.js';
import { logger } from '../logger.js';
import type { OrderBook } from '../types/index.js';

export const redis = new Redis({
  host: config.redis.host,
  port: config.redis.port,
  maxRetriesPerRequest: 3,
  retryStrategy(times) {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
});

redis.on('error', (err) => {
  logger.error({ err }, 'Redis connection error');
});

redis.on('connect', () => {
  logger.info('Connected to Redis');
});

// Order book cache operations
const ORDER_BOOK_PREFIX = 'orderbook:';
const ORDER_BOOK_TTL = 60; // 60 seconds TTL

export async function cacheOrderBook(marketId: string, orderBook: OrderBook): Promise<void> {
  const key = `${ORDER_BOOK_PREFIX}${marketId}`;
  await redis.setex(key, ORDER_BOOK_TTL, JSON.stringify(orderBook));
}

export async function getCachedOrderBook(marketId: string): Promise<OrderBook | null> {
  const key = `${ORDER_BOOK_PREFIX}${marketId}`;
  const data = await redis.get(key);
  if (!data) return null;
  return JSON.parse(data) as OrderBook;
}

// Session cache operations
const SESSION_PREFIX = 'session:';

export async function cacheSession(token: string, userId: string, ttlSeconds: number): Promise<void> {
  const key = `${SESSION_PREFIX}${token}`;
  await redis.setex(key, ttlSeconds, userId);
}

export async function getCachedSession(token: string): Promise<string | null> {
  const key = `${SESSION_PREFIX}${token}`;
  return await redis.get(key);
}

export async function deleteSession(token: string): Promise<void> {
  const key = `${SESSION_PREFIX}${token}`;
  await redis.del(key);
}

// Auth challenge cache
const CHALLENGE_PREFIX = 'challenge:';

export async function cacheChallenge(walletAddress: string, nonce: string, ttlSeconds: number): Promise<void> {
  const key = `${CHALLENGE_PREFIX}${walletAddress.toLowerCase()}`;
  await redis.setex(key, ttlSeconds, nonce);
}

export async function getCachedChallenge(walletAddress: string): Promise<string | null> {
  const key = `${CHALLENGE_PREFIX}${walletAddress.toLowerCase()}`;
  return await redis.get(key);
}

export async function deleteChallenge(walletAddress: string): Promise<void> {
  const key = `${CHALLENGE_PREFIX}${walletAddress.toLowerCase()}`;
  await redis.del(key);
}
