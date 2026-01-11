import { config } from '../config.js';
import { logger } from '../logger.js';
import type { OrderBook, PriceLevel, Market, OrderSide } from '../types/index.js';

interface PolymarketOrderBookResponse {
  market: string;
  asset_id: string;
  bids: Array<{ price: string; size: string }>;
  asks: Array<{ price: string; size: string }>;
  timestamp: string;
}

interface PolymarketMarketResponse {
  id: string;
  question: string;
  description: string;
  end_date_iso: string;
  active: boolean;
  closed: boolean;
  resolved: boolean;
  outcome?: string;
}

interface PolymarketOrderResponse {
  id: string;
  status: 'FILLED' | 'PARTIAL' | 'FAILED' | 'PENDING';
  filled_size: string;
  price: string;
  error?: string;
}

export class PolymarketClient {
  private baseUrl: string;

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl || config.polymarket.apiUrl;
  }

  private async fetch<T>(path: string, options?: RequestInit): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (!response.ok) {
      const error = await response.text();
      logger.error({ url, status: response.status, error }, 'Polymarket API error');
      throw new Error(`Polymarket API error: ${response.status} - ${error}`);
    }

    return response.json() as Promise<T>;
  }

  async getMarkets(): Promise<PolymarketMarketResponse[]> {
    return this.fetch<PolymarketMarketResponse[]>('/markets');
  }

  async getMarket(marketId: string): Promise<PolymarketMarketResponse> {
    return this.fetch<PolymarketMarketResponse>(`/markets/${marketId}`);
  }

  async getOrderBook(marketId: string): Promise<OrderBook> {
    const response = await this.fetch<PolymarketOrderBookResponse>(
      `/orderbook/${marketId}`
    );

    const bids: PriceLevel[] = response.bids
      .map((b) => ({ price: parseFloat(b.price), quantity: parseFloat(b.size) }))
      .sort((a, b) => b.price - a.price);

    const asks: PriceLevel[] = response.asks
      .map((a) => ({ price: parseFloat(a.price), quantity: parseFloat(a.size) }))
      .sort((a, b) => a.price - b.price);

    return {
      marketId,
      bids,
      asks,
      lastUpdated: parseInt(response.timestamp) || Date.now(),
    };
  }

  getBestPrice(orderBook: OrderBook, side: OrderSide): number | null {
    if (side === 'BUY') {
      // Buying means taking from asks (lowest ask price)
      return orderBook.asks[0]?.price ?? null;
    } else {
      // Selling means taking from bids (highest bid price)
      return orderBook.bids[0]?.price ?? null;
    }
  }

  async placeOrder(params: {
    marketId: string;
    side: OrderSide;
    quantity: number;
    type: 'MARKET' | 'LIMIT';
    price?: number;
  }): Promise<{
    status: 'FILLED' | 'PARTIAL' | 'FAILED';
    orderId?: string;
    filledQuantity?: number;
    filledPrice?: number;
    error?: string;
  }> {
    try {
      const response = await this.fetch<PolymarketOrderResponse>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          market_id: params.marketId,
          side: params.side,
          size: params.quantity.toString(),
          type: params.type,
          price: params.price?.toString(),
        }),
      });

      if (response.status === 'FAILED') {
        return {
          status: 'FAILED',
          error: response.error || 'Order execution failed',
        };
      }

      return {
        status: response.status === 'PENDING' ? 'FAILED' : response.status,
        orderId: response.id,
        filledQuantity: parseFloat(response.filled_size),
        filledPrice: parseFloat(response.price),
      };
    } catch (err) {
      logger.error({ err, params }, 'Error placing order on Polymarket');
      return {
        status: 'FAILED',
        error: err instanceof Error ? err.message : 'Unknown error',
      };
    }
  }

  convertToMarket(pm: PolymarketMarketResponse): Omit<Market, 'id' | 'createdAt' | 'updatedAt'> {
    let status: 'ACTIVE' | 'RESOLVED' | 'CANCELLED' = 'ACTIVE';
    if (pm.resolved) {
      status = 'RESOLVED';
    } else if (pm.closed && !pm.active) {
      status = 'CANCELLED';
    }

    return {
      polymarketId: pm.id,
      question: pm.question,
      description: pm.description || '',
      endDate: new Date(pm.end_date_iso).getTime(),
      status,
      outcome: pm.outcome as 'YES' | 'NO' | undefined,
    };
  }
}

export const polymarketClient = new PolymarketClient();
