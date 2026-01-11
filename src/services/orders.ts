import { v4 as uuidv4 } from 'uuid';
import { config } from '../config.js';
import { query, queryOne, transaction } from '../db/postgres.js';
import { cacheOrderBook, getCachedOrderBook } from '../db/redis.js';
import { polymarketClient } from './polymarket.js';
import { lockCollateral, releaseCollateral, deductBalance, updatePosition } from './account.js';
import { logger } from '../logger.js';
import type { Order, OrderBook, MarketOrderRequest, OrderResult, OrderSide } from '../types/index.js';

interface DbOrder {
  id: string;
  user_id: string;
  market_id: string;
  side: string;
  type: string;
  price: string | null;
  quantity: string;
  filled_quantity: string;
  status: string;
  source: string;
  polymarket_order_id: string | null;
  created_at: string;
  updated_at: string;
}

interface DbMarket {
  id: string;
  polymarket_id: string;
  status: string;
}

export async function getOrderBook(marketId: string): Promise<OrderBook | null> {
  // Try cache first
  const cached = await getCachedOrderBook(marketId);
  if (cached && Date.now() - cached.lastUpdated < 1000) {
    return cached;
  }

  // Get market's polymarket ID
  const market = await queryOne<DbMarket>(
    `SELECT id, polymarket_id, status FROM markets WHERE id = $1`,
    [marketId]
  );

  if (!market) {
    logger.warn({ marketId }, 'Market not found');
    return null;
  }

  try {
    const orderBook = await polymarketClient.getOrderBook(market.polymarket_id);
    orderBook.marketId = marketId; // Use our internal ID
    await cacheOrderBook(marketId, orderBook);
    return orderBook;
  } catch (err) {
    logger.error({ err, marketId }, 'Error fetching order book');
    // Return stale cache if available
    return cached;
  }
}

function calculateCollateral(side: OrderSide, quantity: number, price: number): number {
  // For prediction markets: cost is price * quantity for YES, (1-price) * quantity for NO
  // Simplifying here: collateral = price * quantity
  return price * quantity;
}

export async function executeMarketOrder(request: MarketOrderRequest): Promise<OrderResult> {
  const { userId, marketId, side, quantity, expectedPrice } = request;

  // 1. Validate market
  const market = await queryOne<DbMarket>(
    `SELECT id, polymarket_id, status FROM markets WHERE id = $1`,
    [marketId]
  );

  if (!market) {
    return { status: 'FAILED', error: 'Market not found' };
  }

  if (market.status !== 'ACTIVE') {
    return { status: 'FAILED', error: 'Market is not active' };
  }

  // 2. Calculate and lock collateral
  const requiredCollateral = calculateCollateral(side, quantity, expectedPrice);
  const locked = await lockCollateral(userId, requiredCollateral);

  if (!locked) {
    return { status: 'FAILED', error: 'Insufficient balance' };
  }

  // 3. Create order record
  const orderId = uuidv4();
  await query(
    `INSERT INTO orders (id, user_id, market_id, side, type, price, quantity, status, source)
     VALUES ($1, $2, $3, $4, 'MARKET', $5, $6, 'PENDING', 'POLYMARKET')`,
    [orderId, userId, marketId, side, expectedPrice, quantity]
  );

  try {
    // 4. Get current order book
    const orderBook = await getOrderBook(marketId);
    if (!orderBook) {
      throw new Error('Could not fetch order book');
    }

    // 5. Check price tolerance
    const currentPrice = polymarketClient.getBestPrice(orderBook, side);
    if (currentPrice === null) {
      throw new Error('No liquidity available');
    }

    const priceDiff = Math.abs(currentPrice - expectedPrice) / expectedPrice;
    if (priceDiff > config.trading.priceTolerance) {
      // Price moved too much - release collateral and return requote
      await releaseCollateral(userId, requiredCollateral);
      await query(
        `UPDATE orders SET status = 'CANCELLED', updated_at = $1 WHERE id = $2`,
        [Date.now(), orderId]
      );

      logger.info({ orderId, expectedPrice, currentPrice, priceDiff }, 'Price moved, requoting');
      return { status: 'REQUOTE', newPrice: currentPrice };
    }

    // 6. Execute on Polymarket
    const polyResult = await polymarketClient.placeOrder({
      marketId: market.polymarket_id,
      side,
      quantity,
      type: 'MARKET',
    });

    // 7. Handle result
    if (polyResult.status === 'FAILED') {
      await releaseCollateral(userId, requiredCollateral);
      await query(
        `UPDATE orders SET status = 'FAILED', updated_at = $1 WHERE id = $2`,
        [Date.now(), orderId]
      );

      logger.error({ orderId, error: polyResult.error }, 'Order execution failed');
      return { status: 'FAILED', error: polyResult.error };
    }

    const filledQuantity = polyResult.filledQuantity || 0;
    const filledPrice = polyResult.filledPrice || expectedPrice;
    const actualCost = calculateCollateral(side, filledQuantity, filledPrice);

    // Update order
    const orderStatus = polyResult.status === 'PARTIAL' ? 'PARTIAL' : 'FILLED';
    await query(
      `UPDATE orders SET
         status = $1,
         filled_quantity = $2,
         polymarket_order_id = $3,
         updated_at = $4
       WHERE id = $5`,
      [orderStatus, filledQuantity, polyResult.orderId, Date.now(), orderId]
    );

    // Create trade record
    await query(
      `INSERT INTO trades (order_id, user_id, market_id, side, price, quantity, polymarket_order_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [orderId, userId, marketId, side, filledPrice, filledQuantity, polyResult.orderId]
    );

    // Deduct balance and update position
    await deductBalance(userId, actualCost);
    await updatePosition(
      userId,
      marketId,
      side === 'BUY' ? 'YES' : 'NO',
      filledQuantity,
      filledPrice
    );

    // Release any unused collateral (for partial fills)
    if (filledQuantity < quantity) {
      const unusedCollateral = requiredCollateral - actualCost;
      if (unusedCollateral > 0) {
        await releaseCollateral(userId, unusedCollateral);
      }
    }

    logger.info({ orderId, filledQuantity, filledPrice, status: orderStatus }, 'Order executed');

    return {
      status: orderStatus,
      orderId,
      filledQuantity,
      filledPrice,
    };
  } catch (err) {
    // Rollback on error
    await releaseCollateral(userId, requiredCollateral);
    await query(
      `UPDATE orders SET status = 'FAILED', updated_at = $1 WHERE id = $2`,
      [Date.now(), orderId]
    );

    logger.error({ err, orderId }, 'Order execution error');
    return {
      status: 'FAILED',
      error: err instanceof Error ? err.message : 'Unknown error',
    };
  }
}

export async function getOrder(orderId: string, userId: string): Promise<Order | null> {
  const row = await queryOne<DbOrder>(
    `SELECT * FROM orders WHERE id = $1 AND user_id = $2`,
    [orderId, userId]
  );

  if (!row) return null;

  return {
    id: row.id,
    userId: row.user_id,
    marketId: row.market_id,
    side: row.side as OrderSide,
    type: row.type as 'MARKET' | 'LIMIT',
    price: row.price ? parseFloat(row.price) : undefined,
    quantity: parseFloat(row.quantity),
    filledQuantity: parseFloat(row.filled_quantity),
    status: row.status as Order['status'],
    source: row.source as 'POLYMARKET',
    createdAt: parseInt(row.created_at),
    updatedAt: parseInt(row.updated_at),
  };
}

export async function getUserOrders(userId: string, limit = 50): Promise<Order[]> {
  const rows = await query<DbOrder>(
    `SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2`,
    [userId, limit]
  );

  return rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    marketId: row.market_id,
    side: row.side as OrderSide,
    type: row.type as 'MARKET' | 'LIMIT',
    price: row.price ? parseFloat(row.price) : undefined,
    quantity: parseFloat(row.quantity),
    filledQuantity: parseFloat(row.filled_quantity),
    status: row.status as Order['status'],
    source: row.source as 'POLYMARKET',
    createdAt: parseInt(row.created_at),
    updatedAt: parseInt(row.updated_at),
  }));
}
