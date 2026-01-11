import { Router } from 'express';
import { z } from 'zod';
import { createChallenge, verifySignature, logout, validateSession } from '../services/auth.js';
import { logger } from '../logger.js';

const router = Router();

const connectSchema = z.object({
  walletAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/, 'Invalid wallet address'),
});

const verifySchema = z.object({
  walletAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/, 'Invalid wallet address'),
  signature: z.string().min(1, 'Signature required'),
  nonce: z.string().min(1, 'Nonce required'),
});

// Request auth challenge
router.post('/connect', async (req, res) => {
  try {
    const { walletAddress } = connectSchema.parse(req.body);
    const challenge = await createChallenge(walletAddress);
    res.json(challenge);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0]?.message });
    }
    logger.error({ err }, 'Error creating auth challenge');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Verify signature and create session
router.post('/verify', async (req, res) => {
  try {
    const { walletAddress, signature, nonce } = verifySchema.parse(req.body);
    const session = await verifySignature(walletAddress, signature, nonce);

    if (!session) {
      return res.status(401).json({ error: 'Invalid signature or expired nonce' });
    }

    res.json({
      userId: session.userId,
      walletAddress: session.walletAddress,
      token: session.token,
      expiresAt: session.expiresAt,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0]?.message });
    }
    logger.error({ err }, 'Error verifying signature');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get current session
router.get('/session', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');

  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }

  const session = await validateSession(token);

  if (!session) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  res.json({
    userId: session.userId,
    walletAddress: session.walletAddress,
  });
});

// Logout
router.post('/logout', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');

  if (token) {
    await logout(token);
  }

  res.json({ success: true });
});

export { router as authRouter };
