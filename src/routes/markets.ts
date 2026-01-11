import { Router } from 'express';
import { getMarkets, getMarket } from '../services/markets.js';
import { getOrderBook } from '../services/orders.js';
import { logger } from '../logger.js';

const router = Router();

// Get all active markets
router.get('/', async (_req, res) => {
  try {
    const markets = await getMarkets();
    res.json(markets);
  } catch (err) {
    logger.error({ err }, 'Error fetching markets');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get market by ID
router.get('/:id', async (req, res) => {
  try {
    const market = await getMarket(req.params.id);

    if (!market) {
      return res.status(404).json({ error: 'Market not found' });
    }

    res.json(market);
  } catch (err) {
    logger.error({ err, marketId: req.params.id }, 'Error fetching market');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get order book for market
router.get('/:id/orderbook', async (req, res) => {
  try {
    const orderBook = await getOrderBook(req.params.id);

    if (!orderBook) {
      return res.status(404).json({ error: 'Order book not found' });
    }

    res.json(orderBook);
  } catch (err) {
    logger.error({ err, marketId: req.params.id }, 'Error fetching order book');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export { router as marketsRouter };
