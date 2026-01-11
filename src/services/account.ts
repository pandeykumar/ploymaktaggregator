import { query, queryOne, transaction } from '../db/postgres.js';
import { logger } from '../logger.js';
import type { UserAccount, Position } from '../types/index.js';

interface DbUser {
  id: string;
  wallet_address: string;
  balance: string;
  locked_balance: string;
  created_at: string;
}

interface DbPosition {
  id: string;
  user_id: string;
  market_id: string;
  side: string;
  quantity: string;
  average_price: string;
  created_at: string;
  updated_at: string;
}

export async function getAccount(userId: string): Promise<UserAccount | null> {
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

export async function getBalance(userId: string): Promise<{ balance: number; lockedBalance: number } | null> {
  const user = await queryOne<DbUser>(
    `SELECT balance, locked_balance FROM users WHERE id = $1`,
    [userId]
  );

  if (!user) return null;

  return {
    balance: parseFloat(user.balance),
    lockedBalance: parseFloat(user.locked_balance),
  };
}

export async function lockCollateral(userId: string, amount: number): Promise<boolean> {
  return await transaction(async (client) => {
    // Get current balance with row lock
    const result = await client.query(
      `SELECT balance, locked_balance FROM users WHERE id = $1 FOR UPDATE`,
      [userId]
    );

    const user = result.rows[0] as DbUser | undefined;
    if (!user) {
      throw new Error('User not found');
    }

    const availableBalance = parseFloat(user.balance) - parseFloat(user.locked_balance);
    if (availableBalance < amount) {
      logger.warn({ userId, required: amount, available: availableBalance }, 'Insufficient balance for collateral lock');
      return false;
    }

    await client.query(
      `UPDATE users SET locked_balance = locked_balance + $1 WHERE id = $2`,
      [amount, userId]
    );

    logger.info({ userId, amount }, 'Locked collateral');
    return true;
  });
}

export async function releaseCollateral(userId: string, amount: number): Promise<void> {
  await query(
    `UPDATE users SET locked_balance = GREATEST(locked_balance - $1, 0) WHERE id = $2`,
    [amount, userId]
  );
  logger.info({ userId, amount }, 'Released collateral');
}

export async function deductBalance(userId: string, amount: number): Promise<void> {
  await query(
    `UPDATE users SET
       balance = balance - $1,
       locked_balance = GREATEST(locked_balance - $1, 0)
     WHERE id = $2`,
    [amount, userId]
  );
  logger.info({ userId, amount }, 'Deducted balance');
}

export async function creditBalance(userId: string, amount: number): Promise<void> {
  await query(
    `UPDATE users SET balance = balance + $1 WHERE id = $2`,
    [amount, userId]
  );
  logger.info({ userId, amount }, 'Credited balance');
}

export async function deposit(userId: string, amount: number): Promise<void> {
  await creditBalance(userId, amount);
  logger.info({ userId, amount }, 'Deposit completed');
}

export async function withdraw(userId: string, amount: number): Promise<boolean> {
  return await transaction(async (client) => {
    const result = await client.query(
      `SELECT balance, locked_balance FROM users WHERE id = $1 FOR UPDATE`,
      [userId]
    );

    const user = result.rows[0] as DbUser | undefined;
    if (!user) {
      throw new Error('User not found');
    }

    const availableBalance = parseFloat(user.balance) - parseFloat(user.locked_balance);
    if (availableBalance < amount) {
      logger.warn({ userId, required: amount, available: availableBalance }, 'Insufficient balance for withdrawal');
      return false;
    }

    await client.query(
      `UPDATE users SET balance = balance - $1 WHERE id = $2`,
      [amount, userId]
    );

    logger.info({ userId, amount }, 'Withdrawal completed');
    return true;
  });
}

export async function getPositions(userId: string): Promise<Position[]> {
  const rows = await query<DbPosition>(
    `SELECT * FROM positions WHERE user_id = $1 AND quantity > 0`,
    [userId]
  );

  return rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    marketId: row.market_id,
    side: row.side as 'YES' | 'NO',
    quantity: parseFloat(row.quantity),
    averagePrice: parseFloat(row.average_price),
    createdAt: parseInt(row.created_at),
    updatedAt: parseInt(row.updated_at),
  }));
}

export async function updatePosition(
  userId: string,
  marketId: string,
  side: 'YES' | 'NO',
  quantity: number,
  price: number
): Promise<void> {
  await transaction(async (client) => {
    // Check for existing position
    const result = await client.query(
      `SELECT * FROM positions WHERE user_id = $1 AND market_id = $2 AND side = $3 FOR UPDATE`,
      [userId, marketId, side]
    );

    const existing = result.rows[0] as DbPosition | undefined;

    if (existing) {
      // Update existing position with weighted average price
      const existingQty = parseFloat(existing.quantity);
      const existingPrice = parseFloat(existing.average_price);
      const newTotalQty = existingQty + quantity;
      const newAvgPrice = (existingQty * existingPrice + quantity * price) / newTotalQty;

      await client.query(
        `UPDATE positions SET
           quantity = $1,
           average_price = $2,
           updated_at = $3
         WHERE id = $4`,
        [newTotalQty, newAvgPrice, Date.now(), existing.id]
      );
    } else {
      // Create new position
      await client.query(
        `INSERT INTO positions (user_id, market_id, side, quantity, average_price)
         VALUES ($1, $2, $3, $4, $5)`,
        [userId, marketId, side, quantity, price]
      );
    }

    logger.info({ userId, marketId, side, quantity, price }, 'Position updated');
  });
}
