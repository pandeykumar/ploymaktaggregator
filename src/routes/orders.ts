import { Router } from 'express';
import { z } from 'zod';
import { executeMarketOrder, getOrder, getUserOrders } from '../services/orders.js';
import { wsManager } from '../websocket/server.js';
import { authMiddleware } from '../middleware/auth.js';
import { logger } from '../logger.js';

const router = Router();

// All order routes require authentication
router.use(authMiddleware);

const marketOrderSchema = z.object({
  marketId: z.string().uuid('Invalid market ID'),
  side: z.enum(['BUY', 'SELL']),
  quantity: z.number().positive('Quantity must be positive'),
  expectedPrice: z.number().min(0).max(1, 'Price must be between 0 and 1'),
});

// Place market order
router.post('/', async (req, res) => {
  try {
    const data = marketOrderSchema.parse(req.body);
    const userId = req.user!.userId;

    const result = await executeMarketOrder({
      userId,
      marketId: data.marketId,
      side: data.side,
      quantity: data.quantity,
      expectedPrice: data.expectedPrice,
    });

    // Send WebSocket notification
    if (result.status !== 'REQUOTE') {
      wsManager.sendOrderUpdate(userId, {
        orderId: result.orderId || '',
        status: result.status as 'PENDING' | 'FILLED' | 'PARTIAL' | 'FAILED' | 'CANCELLED',
        filledQuantity: result.filledQuantity || 0,
        remainingQuantity: data.quantity - (result.filledQuantity || 0),
        reason: result.error,
      });
    }

    if (result.status === 'REQUOTE') {
      return res.status(409).json({
        status: 'REQUOTE',
        newPrice: result.newPrice,
        message: 'Price has moved. Please confirm new price.',
      });
    }

    if (result.status === 'FAILED') {
      return res.status(400).json({
        status: 'FAILED',
        error: result.error,
      });
    }

    res.json(result);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0]?.message });
    }
    logger.error({ err }, 'Error placing order');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get user's orders
router.get('/', async (req, res) => {
  try {
    const userId = req.user!.userId;
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);

    const orders = await getUserOrders(userId, limit);
    res.json(orders);
  } catch (err) {
    logger.error({ err }, 'Error fetching orders');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get specific order
router.get('/:id', async (req, res) => {
  try {
    const userId = req.user!.userId;
    const order = await getOrder(req.params.id, userId);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    res.json(order);
  } catch (err) {
    logger.error({ err, orderId: req.params.id }, 'Error fetching order');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export { router as ordersRouter };
