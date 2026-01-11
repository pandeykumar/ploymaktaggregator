import { query, queryOne } from '../db/postgres.js';
import { polymarketClient } from './polymarket.js';
import { logger } from '../logger.js';
import type { Market } from '../types/index.js';

interface DbMarket {
  id: string;
  polymarket_id: string;
  question: string;
  description: string;
  end_date: string;
  status: string;
  outcome: string | null;
  created_at: string;
  updated_at: string;
}

export async function syncMarkets(): Promise<void> {
  logger.info('Syncing markets from Polymarket...');

  try {
    const polymarkets = await polymarketClient.getMarkets();

    for (const pm of polymarkets) {
      const marketData = polymarketClient.convertToMarket(pm);

      // Upsert market
      await query(
        `INSERT INTO markets (polymarket_id, question, description, end_date, status, outcome)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (polymarket_id) DO UPDATE SET
           question = EXCLUDED.question,
           description = EXCLUDED.description,
           end_date = EXCLUDED.end_date,
           status = EXCLUDED.status,
           outcome = EXCLUDED.outcome,
           updated_at = $7`,
        [
          marketData.polymarketId,
          marketData.question,
          marketData.description,
          marketData.endDate,
          marketData.status,
          marketData.outcome,
          Date.now(),
        ]
      );
    }

    logger.info({ count: polymarkets.length }, 'Markets synced');
  } catch (err) {
    logger.error({ err }, 'Error syncing markets');
    throw err;
  }
}

export async function getMarkets(): Promise<Market[]> {
  const rows = await query<DbMarket>(
    `SELECT * FROM markets WHERE status = 'ACTIVE' ORDER BY end_date ASC`
  );

  return rows.map(dbToMarket);
}

export async function getMarket(marketId: string): Promise<Market | null> {
  const row = await queryOne<DbMarket>(
    `SELECT * FROM markets WHERE id = $1`,
    [marketId]
  );

  if (!row) return null;
  return dbToMarket(row);
}

export async function getMarketByPolymarketId(polymarketId: string): Promise<Market | null> {
  const row = await queryOne<DbMarket>(
    `SELECT * FROM markets WHERE polymarket_id = $1`,
    [polymarketId]
  );

  if (!row) return null;
  return dbToMarket(row);
}

function dbToMarket(row: DbMarket): Market {
  return {
    id: row.id,
    polymarketId: row.polymarket_id,
    question: row.question,
    description: row.description,
    endDate: parseInt(row.end_date),
    status: row.status as Market['status'],
    outcome: row.outcome as 'YES' | 'NO' | undefined,
    createdAt: parseInt(row.created_at),
    updatedAt: parseInt(row.updated_at),
  };
}

// Start periodic sync
let syncInterval: NodeJS.Timeout | null = null;

export function startMarketSync(intervalMs = 60000): void {
  // Initial sync
  syncMarkets().catch((err) => logger.error({ err }, 'Initial market sync failed'));

  // Periodic sync
  syncInterval = setInterval(() => {
    syncMarkets().catch((err) => logger.error({ err }, 'Periodic market sync failed'));
  }, intervalMs);

  logger.info({ intervalMs }, 'Market sync started');
}

export function stopMarketSync(): void {
  if (syncInterval) {
    clearInterval(syncInterval);
    syncInterval = null;
    logger.info('Market sync stopped');
  }
}
