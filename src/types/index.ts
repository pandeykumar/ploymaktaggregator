// Order types
export type OrderSide = 'BUY' | 'SELL';
export type OrderType = 'MARKET' | 'LIMIT';
export type OrderStatus = 'PENDING' | 'FILLED' | 'PARTIAL' | 'FAILED' | 'CANCELLED';
export type PositionSide = 'YES' | 'NO';
export type MarketStatus = 'ACTIVE' | 'RESOLVED' | 'CANCELLED';

export interface Order {
  id: string;
  userId: string;
  marketId: string;
  side: OrderSide;
  type: OrderType;
  price?: number;
  quantity: number;
  filledQuantity: number;
  status: OrderStatus;
  source: 'POLYMARKET';
  createdAt: number;
  updatedAt: number;
}

export interface PriceLevel {
  price: number;
  quantity: number;
}

export interface OrderBook {
  marketId: string;
  bids: PriceLevel[];
  asks: PriceLevel[];
  lastUpdated: number;
}

export interface UserAccount {
  id: string;
  walletAddress: string;
  balance: number;
  lockedBalance: number;
  createdAt: number;
}

export interface Position {
  id: string;
  userId: string;
  marketId: string;
  side: PositionSide;
  quantity: number;
  averagePrice: number;
  createdAt: number;
  updatedAt: number;
}

export interface Market {
  id: string;
  polymarketId: string;
  question: string;
  description: string;
  endDate: number;
  status: MarketStatus;
  outcome?: PositionSide;
  createdAt: number;
  updatedAt: number;
}

// API request/response types
export interface MarketOrderRequest {
  userId: string;
  marketId: string;
  side: OrderSide;
  quantity: number;
  expectedPrice: number;
}

export interface OrderResult {
  status: OrderStatus | 'REQUOTE';
  orderId?: string;
  filledQuantity?: number;
  filledPrice?: number;
  newPrice?: number;
  error?: string;
}

// WebSocket event types
export interface TradeEvent {
  id: string;
  marketId: string;
  side: OrderSide;
  price: number;
  quantity: number;
  timestamp: number;
  userId: string;
  polymarketOrderId: string;
}

export interface OrderStatusEvent {
  orderId: string;
  status: OrderStatus;
  filledQuantity: number;
  remainingQuantity: number;
  reason?: string;
}

// Auth types
export interface AuthChallenge {
  nonce: string;
  message: string;
  expiresAt: number;
}

export interface AuthSession {
  userId: string;
  walletAddress: string;
  token: string;
  expiresAt: number;
}
