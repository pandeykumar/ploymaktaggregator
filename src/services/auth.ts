import { ethers } from 'ethers';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config.js';
import { query, queryOne } from '../db/postgres.js';
import { cacheSession, getCachedSession, deleteSession, cacheChallenge, getCachedChallenge, deleteChallenge } from '../db/redis.js';
import { logger } from '../logger.js';
import type { AuthChallenge, AuthSession, UserAccount } from '../types/index.js';

interface DbUser {
  id: string;
  wallet_address: string;
  balance: string;
  locked_balance: string;
  created_at: string;
}

interface DbSession {
  id: string;
  user_id: string;
  token: string;
  expires_at: string;
}

function generateNonce(): string {
  return ethers.hexlify(ethers.randomBytes(32));
}

function generateMessage(walletAddress: string, nonce: string): string {
  return `Sign this message to authenticate with Betting Aggregator.\n\nWallet: ${walletAddress}\nNonce: ${nonce}\n\nThis signature will not trigger any blockchain transaction or cost any gas fees.`;
}

export async function createChallenge(walletAddress: string): Promise<AuthChallenge> {
  const normalizedAddress = walletAddress.toLowerCase();
  const nonce = generateNonce();
  const message = generateMessage(normalizedAddress, nonce);
  const expiresAt = Date.now() + config.auth.challengeExpiryMs;

  // Cache the challenge
  const ttlSeconds = Math.floor(config.auth.challengeExpiryMs / 1000);
  await cacheChallenge(normalizedAddress, nonce, ttlSeconds);

  // Also store in DB for persistence
  await query(
    `INSERT INTO auth_challenges (wallet_address, nonce, message, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [normalizedAddress, nonce, message, expiresAt]
  );

  logger.info({ walletAddress: normalizedAddress }, 'Created auth challenge');

  return { nonce, message, expiresAt };
}

export async function verifySignature(
  walletAddress: string,
  signature: string,
  nonce: string
): Promise<AuthSession | null> {
  const normalizedAddress = walletAddress.toLowerCase();

  // Check cached nonce
  const cachedNonce = await getCachedChallenge(normalizedAddress);
  if (!cachedNonce || cachedNonce !== nonce) {
    logger.warn({ walletAddress: normalizedAddress }, 'Invalid or expired nonce');
    return null;
  }

  // Reconstruct the message
  const message = generateMessage(normalizedAddress, nonce);

  // Verify signature
  try {
    const recoveredAddress = ethers.verifyMessage(message, signature);
    if (recoveredAddress.toLowerCase() !== normalizedAddress) {
      logger.warn({ walletAddress: normalizedAddress, recoveredAddress }, 'Signature verification failed');
      return null;
    }
  } catch (err) {
    logger.error({ err, walletAddress: normalizedAddress }, 'Error verifying signature');
    return null;
  }

  // Clean up used challenge
  await deleteChallenge(normalizedAddress);
  await query(
    `DELETE FROM auth_challenges WHERE wallet_address = $1`,
    [normalizedAddress]
  );

  // Get or create user
  let user = await queryOne<DbUser>(
    `SELECT * FROM users WHERE wallet_address = $1`,
    [normalizedAddress]
  );

  if (!user) {
    const rows = await query<DbUser>(
      `INSERT INTO users (wallet_address) VALUES ($1) RETURNING *`,
      [normalizedAddress]
    );
    user = rows[0]!;
    logger.info({ userId: user.id, walletAddress: normalizedAddress }, 'Created new user');
  }

  // Create session
  const token = uuidv4();
  const expiresAt = Date.now() + config.auth.sessionExpiryMs;

  await query(
    `INSERT INTO auth_sessions (user_id, token, expires_at)
     VALUES ($1, $2, $3)`,
    [user.id, token, expiresAt]
  );

  // Cache session
  const ttlSeconds = Math.floor(config.auth.sessionExpiryMs / 1000);
  await cacheSession(token, user.id, ttlSeconds);

  logger.info({ userId: user.id, walletAddress: normalizedAddress }, 'User authenticated');

  return {
    userId: user.id,
    walletAddress: normalizedAddress,
    token,
    expiresAt,
  };
}

export async function validateSession(token: string): Promise<{ userId: string; walletAddress: string } | null> {
  // Check cache first
  const cachedUserId = await getCachedSession(token);
  if (cachedUserId) {
    const user = await queryOne<DbUser>(
      `SELECT * FROM users WHERE id = $1`,
      [cachedUserId]
    );
    if (user) {
      return { userId: user.id, walletAddress: user.wallet_address };
    }
  }

  // Fall back to DB
  const session = await queryOne<DbSession>(
    `SELECT * FROM auth_sessions WHERE token = $1 AND expires_at > $2`,
    [token, Date.now()]
  );

  if (!session) {
    return null;
  }

  const user = await queryOne<DbUser>(
    `SELECT * FROM users WHERE id = $1`,
    [session.user_id]
  );

  if (!user) {
    return null;
  }

  // Re-cache the session
  const ttlSeconds = Math.floor((parseInt(session.expires_at) - Date.now()) / 1000);
  if (ttlSeconds > 0) {
    await cacheSession(token, user.id, ttlSeconds);
  }

  return { userId: user.id, walletAddress: user.wallet_address };
}

export async function logout(token: string): Promise<void> {
  await deleteSession(token);
  await query(`DELETE FROM auth_sessions WHERE token = $1`, [token]);
  logger.info('User logged out');
}

export async function getUserById(userId: string): Promise<UserAccount | null> {
  const user = await queryOne<DbUser>(
    `SELECT * FROM users WHERE id = $1`,
    [userId]
  );

  if (!user) return null;

  return {
    id: user.id,
    walletAddress: user.wallet_address,
    balance: parseFloat(user.balance),
    lockedBalance: parseFloat(user.locked_balance),
    createdAt: parseInt(user.created_at),
  };
}
