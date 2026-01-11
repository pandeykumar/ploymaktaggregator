import { Router } from 'express';
import { z } from 'zod';
import { getAccount, getBalance, getPositions, withdraw, deposit } from '../services/account.js';
import { authMiddleware } from '../middleware/auth.js';
import { logger } from '../logger.js';

const router = Router();

// All account routes require authentication
router.use(authMiddleware);

const withdrawSchema = z.object({
  amount: z.number().positive('Amount must be positive'),
});

const depositSchema = z.object({
  amount: z.number().positive('Amount must be positive'),
});

// Get account info
router.get('/', async (req, res) => {
  try {
    const userId = req.user!.userId;
    const account = await getAccount(userId);

    if (!account) {
      return res.status(404).json({ error: 'Account not found' });
    }

    res.json(account);
  } catch (err) {
    logger.error({ err }, 'Error fetching account');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get balance
router.get('/balance', async (req, res) => {
  try {
    const userId = req.user!.userId;
    const balance = await getBalance(userId);

    if (!balance) {
      return res.status(404).json({ error: 'Account not found' });
    }

    res.json(balance);
  } catch (err) {
    logger.error({ err }, 'Error fetching balance');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get positions
router.get('/positions', async (req, res) => {
  try {
    const userId = req.user!.userId;
    const positions = await getPositions(userId);
    res.json(positions);
  } catch (err) {
    logger.error({ err }, 'Error fetching positions');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Request withdrawal (to auth wallet only)
router.post('/withdraw', async (req, res) => {
  try {
    const { amount } = withdrawSchema.parse(req.body);
    const userId = req.user!.userId;

    const success = await withdraw(userId, amount);

    if (!success) {
      return res.status(400).json({ error: 'Insufficient balance' });
    }

    // In production, this would initiate an on-chain transfer
    // For MVP, we just update the balance
    res.json({
      success: true,
      message: 'Withdrawal processed',
      amount,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0]?.message });
    }
    logger.error({ err }, 'Error processing withdrawal');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Deposit (for testing - in production this would be detected on-chain)
router.post('/deposit', async (req, res) => {
  try {
    const { amount } = depositSchema.parse(req.body);
    const userId = req.user!.userId;

    await deposit(userId, amount);

    res.json({
      success: true,
      message: 'Deposit credited',
      amount,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0]?.message });
    }
    logger.error({ err }, 'Error processing deposit');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export { router as accountRouter };
