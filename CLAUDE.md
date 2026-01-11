# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Betting Aggregator is a sports betting platform that mirrors Polymarket. It aggregates prediction markets from Polymarket's API, provides wallet-based authentication, and allows users to place market orders routed through Polymarket's order book.

## Commands

### Backend (root directory)
```bash
npm run dev              # Start development server with hot reload (tsx watch)
npm run build            # TypeScript compile to dist/
npm run start            # Run compiled production build
npm run test             # Run tests with vitest
npm run db:setup         # Create database and run migrations
npm run db:create        # Create the database only
npm run db:migrate       # Run migrations only
npm run mock:polymarket  # Start mock Polymarket server on port 3001
```

### Frontend (frontend/ directory)
```bash
cd frontend && npm run dev      # Start Vite dev server
cd frontend && npm run build    # Build for production
```

## Architecture

### Request Flow
1. Express server receives API requests at `/api/*` routes
2. Auth middleware validates session tokens via Redis cache (fallback to Postgres)
3. Services process business logic (order execution, market sync, etc.)
4. WebSocket server broadcasts real-time updates to subscribed clients

### Core Services

**Order Execution (`src/services/orders.ts`)**
- Fetches order book from Polymarket, caches in Redis
- Validates price tolerance (1% default) - returns REQUOTE if price moved too much
- Locks collateral before execution, releases on failure
- Routes orders to Polymarket, records trades in Postgres

**Market Sync (`src/services/markets.ts`)**
- Periodically syncs markets from Polymarket API (default 60s interval)
- Upserts market data to Postgres

**Authentication (`src/services/auth.ts`)**
- Ethereum wallet signature verification using ethers.js
- Challenge-response flow: wallet signs a nonce-containing message
- Sessions stored in both Redis (cache) and Postgres (persistence)

### Data Layer
- **Postgres**: Users, markets, orders, positions, trades, auth sessions
- **Redis**: Order book cache (60s TTL), session cache, auth challenges

### WebSocket Channels
- `orderbook:{marketId}` - Order book updates
- `trades:{marketId}` - Trade events
- `orders:{userId}` - User's order status updates (requires auth)
- `account:{userId}` - Balance updates (requires auth)

## Key Types

Located in `src/types/index.ts`:
- `Order`, `OrderSide` (BUY/SELL), `OrderType` (MARKET/LIMIT), `OrderStatus`
- `Market`, `MarketStatus` (ACTIVE/RESOLVED/CANCELLED)
- `Position`, `PositionSide` (YES/NO)
- `OrderBook`, `PriceLevel`

## Environment Variables

Configure via `.env` or environment:
- `PORT` - Server port (default: 3000)
- `POSTGRES_HOST/PORT/DB/USER/PASSWORD` - Database connection
- `REDIS_HOST/PORT` - Redis connection
- `POLYMARKET_API_URL/WS_URL` - Polymarket endpoints (default: localhost:3001 for mock)

## Database Schema

Tables: `users`, `markets`, `orders`, `positions`, `trades`, `auth_sessions`, `auth_challenges`

Schema defined in `src/db/migrate.ts`. All timestamps stored as epoch milliseconds (BIGINT).
