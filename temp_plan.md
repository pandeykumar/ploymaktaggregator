# Sports Betting Aggregator Platform - Complete Specification

## Overview

A sports betting aggregator platform that mirrors order books from external prediction markets (starting with Polymarket) and allows users to execute trades through a unified interface.

---

## Architecture Model

### Core Model: Pure Aggregator/Router
- Order book is a **mirror** of Polymarket's order book
- User orders execute directly against Polymarket liquidity
- No user-to-user matching (internal netting deferred)
- Platform acts as principal, holding master wallets on external platforms

### Platform Custody Model
- **Platform wallets**: System maintains wallets on Polymarket (and later Kalshi)
- **User wallets**: Users hold balances only on this platform
- **Currency**: USDC (treat USD and USDC as equivalent for MVP)

---

## MVP Scope

**In Scope:**
- Read-only order book mirroring from Polymarket
- Market orders only (immediate execution)
- WebSocket streaming for real-time updates
- Simple React web UI
- Web3 wallet authentication
- Full audit logging

**Deferred to Post-MVP:**
- Limit order queuing with price monitoring
- Multi-platform support (Kalshi, others)
- Internal user-to-user netting
- Fee structure

---

## Order Flow Specifications

### Market Orders
- **Execution**: True immediate execution at best available Polymarket price
- **No confirmation step** - executes instantly
- **Partial fills**: Fill available quantity, cancel remainder (no queuing)

### Price Staleness Handling
- **Strategy**: Requote on mismatch
- If price moved between display and execution, show user new price and require confirmation
- Protects users from unexpected slippage

### Collateral Management
- **Lock on order placement**: Reserve USDC when order is placed
- Release collateral if order is cancelled or fails

---

## Data & Latency Requirements

### Real-Time Data Target
- **Latency**: Sub-500ms freshness for order book data
- **Method**: WebSocket streaming from Polymarket
- Polling as fallback

### Event/Market Discovery
- Poll Polymarket API periodically for active markets
- Mirror all available markets (filtering for sports can come later)

### User-Facing Updates
- **Delivery**: WebSocket subscription
- Push real-time updates for: order status, fills, price changes
- WebSocket push + UI toast for execution failures

---

## Data Persistence

### Database Architecture
| Layer | Technology | Purpose |
|-------|------------|---------|
| Hot data | Redis | Order book cache, sessions, real-time state |
| Persistence | PostgreSQL | User balances, audit logs, trade history, positions |

### Audit Requirements
- **Full audit log**: Persist every order, fill, cancellation with timestamps
- Required for compliance and debugging

---

## Settlement & Lifecycle

### Event Settlement
- **Method**: Auto-settle with notification
- Automatically credit/debit user wallets when Polymarket event resolves
- Send notification and log for transparency

### Order Cancellation (Post-MVP for limit orders)
- Limit orders live purely locally until execution
- Cancel is instant local operation (no Polymarket API call needed)

---

## User Management

### Authentication
- **Model**: Web3 wallet-based
- Users connect crypto wallet (MetaMask, etc.)
- Sign messages for authentication (like Polymarket)

### Deposits
- **Method**: Direct to platform wallet
- Users send USDC directly to platform's hot wallet address
- Track deposits by monitoring on-chain transfers

### Withdrawals
- **Restriction**: Auth wallet only
- Withdrawals permitted only to the wallet used for authentication
- Prevents unauthorized fund extraction

---

## Error Handling

### Execution Failures
- **Notification**: WebSocket push + UI toast
- Immediate real-time notification when Polymarket execution fails
- Include failure reason (API error, price moved, insufficient liquidity)

### Rollback Strategy (for future limit orders)
- Optimistic with rollback
- If external execution fails, unwind entire internal match
- Notify both parties trade is cancelled

---

## Technical Architecture

### Tech Stack
| Component | Technology |
|-----------|------------|
| Backend | TypeScript / Node.js |
| Frontend | React |
| Hot Cache | Redis |
| Database | PostgreSQL |
| Real-time | WebSocket (ws or socket.io) |
| Blockchain | ethers.js / viem for Web3 |

### Concurrency Model
- **Lock-based multithreading**
- Fine-grained locks on order book data structures
- Allows parallel processing with controlled access

### Testing Strategy
- **Mock Polymarket API**
- Build mock server simulating Polymarket responses
- Allows safe development without risking real funds

### Deployment
- **Local/self-hosted first**
- Run locally for MVP
- Production deployment planning deferred

---

## API Design

### REST Endpoints (MVP)
```
POST /api/auth/connect          # Initiate wallet connection
POST /api/auth/verify           # Verify signed message

GET  /api/markets               # List available markets
GET  /api/markets/:id           # Get market details
GET  /api/markets/:id/orderbook # Get order book

POST /api/orders                # Place market order
GET  /api/orders                # Get user's orders
GET  /api/orders/:id            # Get order details

GET  /api/account/balance       # Get USDC balance
GET  /api/account/positions     # Get open positions
POST /api/account/withdraw      # Request withdrawal
```

### WebSocket Channels
```
orderbook:{marketId}    # Real-time order book updates
orders:{userId}         # User's order status updates
trades:{marketId}       # Market trade stream
account:{userId}        # Balance and position updates
```

### Event Types
```typescript
interface TradeEvent {
  id: string;
  marketId: string;
  side: 'BUY' | 'SELL';
  price: number;
  quantity: number;
  timestamp: number;
  userId: string;
  polymarketOrderId: string;
}

interface OrderStatusEvent {
  orderId: string;
  status: 'PENDING' | 'FILLED' | 'PARTIAL' | 'FAILED' | 'CANCELLED';
  filledQuantity: number;
  remainingQuantity: number;
  reason?: string;
}
```

---

## Data Structures

### Order
```typescript
interface Order {
  id: string;
  userId: string;
  marketId: string;
  side: 'BUY' | 'SELL';
  type: 'MARKET' | 'LIMIT';  // LIMIT deferred
  price?: number;            // For LIMIT orders
  quantity: number;
  filledQuantity: number;
  status: OrderStatus;
  source: 'POLYMARKET';      // Extensible for Kalshi later
  createdAt: number;
  updatedAt: number;
}
```

### Order Book (Mirror)
```typescript
interface OrderBook {
  marketId: string;
  bids: PriceLevel[];  // Sorted descending by price
  asks: PriceLevel[];  // Sorted ascending by price
  lastUpdated: number;
}

interface PriceLevel {
  price: number;
  quantity: number;
  // No individual orders exposed - just aggregated levels
}
```

### User Account
```typescript
interface UserAccount {
  id: string;
  walletAddress: string;
  balance: number;        // Available USDC
  lockedBalance: number;  // Reserved for pending orders
  createdAt: number;
}
```

---

## Fees
- **No fees initially**
- Free to use during growth phase
- Monetization strategy to be determined post-MVP

---

## Implementation Plan

### Phase 1: Foundation
1. Set up TypeScript/Node.js backend with Express
2. Set up PostgreSQL + Redis
3. Implement Web3 wallet authentication
4. Create user account management

### Phase 2: Polymarket Integration
1. Build Polymarket API client
2. Implement order book mirroring via WebSocket
3. Build mock Polymarket server for testing
4. Implement market order execution

### Phase 3: Real-Time Infrastructure
1. Set up WebSocket server for clients
2. Implement order book streaming to users
3. Implement order status notifications
4. Build failure notification system

### Phase 4: Frontend
1. Set up React application
2. Build wallet connection flow
3. Build order book display
4. Build order placement UI
5. Build account/positions view

### Phase 5: Testing & Polish
1. End-to-end testing with mock Polymarket
2. Error handling and edge cases
3. Basic monitoring/logging
4. Documentation

---

## Verification Plan

1. **Unit tests**: Core matching logic, order validation
2. **Integration tests**: Polymarket API client with mock server
3. **E2E tests**: Full order flow from UI to mock execution
4. **Manual testing**: Place test orders via UI, verify order book updates

---

## Open Questions Resolved

| Question | Decision |
|----------|----------|
| Currency handling | USDC only, treat as equivalent to USD |
| Order book source | Mirror Polymarket only (no internal orders) |
| Netting | Deferred - all orders hit external platform |
| Hedge timing | N/A for pure aggregator model |
| Price discovery | External reference (Polymarket prices) |
| External fill for limits | Deferred - MVP is market orders only |
| Limit order queue | Deferred to post-MVP |
| Rollback scope | Full unwind on failure |
| Auth model | Web3 wallet |
| Concurrency | Lock-based multithreading |
| Event mapping | Single source (Polymarket) initially |
| Fees | None initially |
