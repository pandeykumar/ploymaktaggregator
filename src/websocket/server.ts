import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';
import { validateSession } from '../services/auth.js';
import { logger } from '../logger.js';
import type { OrderBook, TradeEvent, OrderStatusEvent } from '../types/index.js';

interface AuthenticatedWebSocket extends WebSocket {
  userId?: string;
  walletAddress?: string;
  subscriptions: Set<string>;
  isAlive: boolean;
}

interface WsMessage {
  type: 'subscribe' | 'unsubscribe' | 'auth';
  channel?: string;
  token?: string;
}

class WebSocketManager {
  private wss: WebSocketServer | null = null;
  private clients: Set<AuthenticatedWebSocket> = new Set();
  private heartbeatInterval: NodeJS.Timeout | null = null;

  initialize(server: Server): void {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws: WebSocket) => {
      const client = ws as AuthenticatedWebSocket;
      client.subscriptions = new Set();
      client.isAlive = true;
      this.clients.add(client);

      logger.info({ clientCount: this.clients.size }, 'WebSocket client connected');

      client.on('pong', () => {
        client.isAlive = true;
      });

      client.on('message', async (data) => {
        try {
          const message = JSON.parse(data.toString()) as WsMessage;
          await this.handleMessage(client, message);
        } catch (err) {
          logger.error({ err }, 'Error handling WebSocket message');
          client.send(JSON.stringify({ type: 'error', message: 'Invalid message format' }));
        }
      });

      client.on('close', () => {
        this.clients.delete(client);
        logger.info({ clientCount: this.clients.size }, 'WebSocket client disconnected');
      });

      client.on('error', (err) => {
        logger.error({ err }, 'WebSocket client error');
        this.clients.delete(client);
      });

      // Send welcome message
      client.send(JSON.stringify({ type: 'connected', message: 'Connected to Betting Aggregator' }));
    });

    // Start heartbeat
    this.heartbeatInterval = setInterval(() => {
      this.clients.forEach((client) => {
        if (!client.isAlive) {
          client.terminate();
          this.clients.delete(client);
          return;
        }
        client.isAlive = false;
        client.ping();
      });
    }, 30000);

    logger.info('WebSocket server initialized');
  }

  private async handleMessage(client: AuthenticatedWebSocket, message: WsMessage): Promise<void> {
    switch (message.type) {
      case 'auth':
        await this.handleAuth(client, message.token);
        break;
      case 'subscribe':
        this.handleSubscribe(client, message.channel);
        break;
      case 'unsubscribe':
        this.handleUnsubscribe(client, message.channel);
        break;
      default:
        client.send(JSON.stringify({ type: 'error', message: 'Unknown message type' }));
    }
  }

  private async handleAuth(client: AuthenticatedWebSocket, token?: string): Promise<void> {
    if (!token) {
      client.send(JSON.stringify({ type: 'auth_error', message: 'Token required' }));
      return;
    }

    const session = await validateSession(token);
    if (!session) {
      client.send(JSON.stringify({ type: 'auth_error', message: 'Invalid token' }));
      return;
    }

    client.userId = session.userId;
    client.walletAddress = session.walletAddress;
    client.send(JSON.stringify({ type: 'authenticated', userId: session.userId }));

    logger.info({ userId: session.userId }, 'WebSocket client authenticated');
  }

  private handleSubscribe(client: AuthenticatedWebSocket, channel?: string): void {
    if (!channel) {
      client.send(JSON.stringify({ type: 'error', message: 'Channel required' }));
      return;
    }

    // For user-specific channels, require authentication
    if (channel.startsWith('orders:') || channel.startsWith('account:')) {
      if (!client.userId) {
        client.send(JSON.stringify({ type: 'error', message: 'Authentication required' }));
        return;
      }

      // Ensure user can only subscribe to their own channels
      const [, userId] = channel.split(':');
      if (userId !== client.userId) {
        client.send(JSON.stringify({ type: 'error', message: 'Unauthorized' }));
        return;
      }
    }

    client.subscriptions.add(channel);
    client.send(JSON.stringify({ type: 'subscribed', channel }));

    logger.debug({ channel, userId: client.userId }, 'Client subscribed to channel');
  }

  private handleUnsubscribe(client: AuthenticatedWebSocket, channel?: string): void {
    if (!channel) {
      client.send(JSON.stringify({ type: 'error', message: 'Channel required' }));
      return;
    }

    client.subscriptions.delete(channel);
    client.send(JSON.stringify({ type: 'unsubscribed', channel }));
  }

  broadcast(channel: string, data: unknown): void {
    const message = JSON.stringify({ type: 'message', channel, data });

    this.clients.forEach((client) => {
      if (client.subscriptions.has(channel) && client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  }

  sendToUser(userId: string, event: string, data: unknown): void {
    const message = JSON.stringify({ type: event, data });

    this.clients.forEach((client) => {
      if (client.userId === userId && client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  }

  broadcastOrderBook(marketId: string, orderBook: OrderBook): void {
    this.broadcast(`orderbook:${marketId}`, orderBook);
  }

  broadcastTrade(marketId: string, trade: TradeEvent): void {
    this.broadcast(`trades:${marketId}`, trade);
  }

  sendOrderUpdate(userId: string, orderUpdate: OrderStatusEvent): void {
    this.sendToUser(userId, 'order_update', orderUpdate);
    this.broadcast(`orders:${userId}`, orderUpdate);
  }

  sendAccountUpdate(userId: string, data: { balance: number; lockedBalance: number }): void {
    this.sendToUser(userId, 'account_update', data);
    this.broadcast(`account:${userId}`, data);
  }

  shutdown(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }

    this.clients.forEach((client) => {
      client.close(1001, 'Server shutting down');
    });

    if (this.wss) {
      this.wss.close();
    }

    logger.info('WebSocket server shut down');
  }
}

export const wsManager = new WebSocketManager();
