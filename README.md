# Betting Aggregator

A sports betting aggregator platform that mirrors Polymarket order books and enables users to execute trades through a unified interface with Web3 wallet authentication.

## Tech Stack

**Backend:** TypeScript, Node.js, Express, PostgreSQL, Redis, WebSocket
**Frontend:** React, Vite, Tailwind CSS
**Blockchain:** ethers.js for Web3 wallet integration

## Getting Started

### Prerequisites

- Node.js 18+
- PostgreSQL
- Redis

### Installation

```bash
# Install backend dependencies
npm install

# Install frontend dependencies
cd frontend && npm install
```

### Environment Variables

Create a `.env` file in the root directory:

```env
PORT=3000
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=betting_aggregator
POSTGRES_USER=postgres
POSTGRES_PASSWORD=password
REDIS_HOST=localhost
REDIS_PORT=6379
POLYMARKET_API_URL=http://localhost:3001
POLYMARKET_WS_URL=ws://localhost:3001
```

### Database Setup

```bash
npm run db:setup    # Creates database and runs migrations
```

### Running the Application

```bash
# Start mock Polymarket server (for development)
npm run mock:polymarket

# Start backend (in another terminal)
npm run dev

# Start frontend (in another terminal)
cd frontend && npm run dev
```

## Scripts

### Backend

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server with hot reload |
| `npm run build` | Compile TypeScript to dist/ |
| `npm run start` | Run production build |
| `npm run test` | Run tests with Vitest |
| `npm run db:setup` | Create database and run migrations |
| `npm run mock:polymarket` | Start mock Polymarket server on port 3001 |

### Frontend

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server |
| `npm run build` | Build for production |

## API Endpoints

### Authentication
- `POST /api/auth/connect` - Initiate wallet connection
- `POST /api/auth/verify` - Verify signed message

### Markets
- `GET /api/markets` - List available markets
- `GET /api/markets/:id` - Get market details
- `GET /api/markets/:id/orderbook` - Get order book

### Orders
- `POST /api/orders` - Place market order
- `GET /api/orders` - Get user's orders
- `GET /api/orders/:id` - Get order details

### Account
- `GET /api/account/balance` - Get USDC balance
- `GET /api/account/positions` - Get open positions
- `POST /api/account/withdraw` - Request withdrawal

## WebSocket Channels

- `orderbook:{marketId}` - Real-time order book updates
- `trades:{marketId}` - Trade events
- `orders:{userId}` - User order status updates (authenticated)
- `account:{userId}` - Balance updates (authenticated)

## Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Frontend  │────▶│   Express   │────▶│  Polymarket │
│   (React)   │◀────│   Server    │◀────│     API     │
└─────────────┘     └──────┬──────┘     └─────────────┘
                           │
              ┌────────────┴────────────┐
              ▼                         ▼
       ┌──────────┐              ┌──────────┐
       │  Redis   │              │ Postgres │
       │ (cache)  │              │  (data)  │
       └──────────┘              └──────────┘
```

- **Redis**: Order book cache (60s TTL), session cache, auth challenges
- **PostgreSQL**: Users, markets, orders, positions, trades, sessions

## License

MIT
