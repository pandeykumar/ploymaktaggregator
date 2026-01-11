import express from 'express';
import { v4 as uuidv4 } from 'uuid';

const app = express();
app.use(express.json());

// Mock data
const markets = [
  {
    id: 'market-1',
    question: 'Will Bitcoin reach $100k by end of 2025?',
    description: 'Resolves YES if Bitcoin price exceeds $100,000 USD on any major exchange before January 1, 2026.',
    end_date_iso: '2025-12-31T23:59:59Z',
    active: true,
    closed: false,
    resolved: false,
  },
  {
    id: 'market-2',
    question: 'Will the Fed cut rates in Q1 2025?',
    description: 'Resolves YES if the Federal Reserve announces a rate cut in Q1 2025.',
    end_date_iso: '2025-03-31T23:59:59Z',
    active: true,
    closed: false,
    resolved: false,
  },
  {
    id: 'market-3',
    question: 'Will SpaceX Starship reach orbit in 2025?',
    description: 'Resolves YES if SpaceX Starship completes a full orbital flight in 2025.',
    end_date_iso: '2025-12-31T23:59:59Z',
    active: true,
    closed: false,
    resolved: false,
  },
];

// Mock order books
const orderBooks: Record<string, { bids: Array<{ price: string; size: string }>; asks: Array<{ price: string; size: string }> }> = {
  'market-1': {
    bids: [
      { price: '0.65', size: '1000' },
      { price: '0.64', size: '2500' },
      { price: '0.63', size: '5000' },
      { price: '0.62', size: '3000' },
      { price: '0.60', size: '10000' },
    ],
    asks: [
      { price: '0.67', size: '1500' },
      { price: '0.68', size: '2000' },
      { price: '0.69', size: '3500' },
      { price: '0.70', size: '5000' },
      { price: '0.72', size: '8000' },
    ],
  },
  'market-2': {
    bids: [
      { price: '0.45', size: '2000' },
      { price: '0.44', size: '3000' },
      { price: '0.43', size: '4000' },
    ],
    asks: [
      { price: '0.48', size: '1800' },
      { price: '0.49', size: '2500' },
      { price: '0.50', size: '5000' },
    ],
  },
  'market-3': {
    bids: [
      { price: '0.78', size: '3000' },
      { price: '0.77', size: '4500' },
      { price: '0.76', size: '6000' },
    ],
    asks: [
      { price: '0.80', size: '2000' },
      { price: '0.81', size: '3000' },
      { price: '0.82', size: '5000' },
    ],
  },
};

// Routes
app.get('/markets', (_req, res) => {
  res.json(markets);
});

app.get('/markets/:id', (req, res) => {
  const market = markets.find((m) => m.id === req.params.id);
  if (!market) {
    return res.status(404).json({ error: 'Market not found' });
  }
  res.json(market);
});

app.get('/orderbook/:marketId', (req, res) => {
  const orderBook = orderBooks[req.params.marketId];
  if (!orderBook) {
    return res.status(404).json({ error: 'Order book not found' });
  }

  // Add some randomness to simulate live market
  const jitter = () => (Math.random() - 0.5) * 0.01;
  const jitteredBids = orderBook.bids.map((b) => ({
    price: (parseFloat(b.price) + jitter()).toFixed(2),
    size: b.size,
  }));
  const jitteredAsks = orderBook.asks.map((a) => ({
    price: (parseFloat(a.price) + jitter()).toFixed(2),
    size: a.size,
  }));

  res.json({
    market: req.params.marketId,
    asset_id: req.params.marketId,
    bids: jitteredBids,
    asks: jitteredAsks,
    timestamp: Date.now().toString(),
  });
});

app.post('/orders', (req, res) => {
  const { market_id, side, size, type } = req.body;

  // Simulate order execution
  const orderBook = orderBooks[market_id];
  if (!orderBook) {
    return res.status(400).json({
      id: uuidv4(),
      status: 'FAILED',
      filled_size: '0',
      price: '0',
      error: 'Market not found',
    });
  }

  // Get best price
  const quantity = parseFloat(size);
  let filledQuantity = 0;
  let totalCost = 0;
  const levels = side === 'BUY' ? orderBook.asks : orderBook.bids;

  for (const level of levels) {
    const levelPrice = parseFloat(level.price);
    const levelSize = parseFloat(level.size);
    const remaining = quantity - filledQuantity;

    if (remaining <= 0) break;

    const fillSize = Math.min(remaining, levelSize);
    filledQuantity += fillSize;
    totalCost += fillSize * levelPrice;
  }

  const avgPrice = filledQuantity > 0 ? totalCost / filledQuantity : 0;

  // Simulate occasional failures (5% chance)
  if (Math.random() < 0.05) {
    return res.json({
      id: uuidv4(),
      status: 'FAILED',
      filled_size: '0',
      price: '0',
      error: 'Simulated execution failure',
    });
  }

  // Determine status
  let status: 'FILLED' | 'PARTIAL' = 'FILLED';
  if (filledQuantity < quantity) {
    status = 'PARTIAL';
  }

  res.json({
    id: uuidv4(),
    status,
    filled_size: filledQuantity.toString(),
    price: avgPrice.toFixed(4),
  });
});

const PORT = process.env.MOCK_PORT || 3001;

app.listen(PORT, () => {
  console.log(`Mock Polymarket server running on port ${PORT}`);
  console.log(`Available markets: ${markets.map((m) => m.id).join(', ')}`);
});
