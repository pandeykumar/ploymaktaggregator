import { useState, useEffect, useCallback } from 'react';
import { BrowserProvider } from 'ethers';
import { Header, MarketCard, OrderBook, TradePanel, PositionsList, Toast } from './components';

interface Market {
  id: string;
  polymarketId: string;
  question: string;
  description: string;
  endDate: number;
  status: string;
}

interface OrderBookData {
  marketId: string;
  bids: Array<{ price: number; quantity: number }>;
  asks: Array<{ price: number; quantity: number }>;
  lastUpdated: number;
}

interface Position {
  id: string;
  marketId: string;
  side: 'YES' | 'NO';
  quantity: number;
  averagePrice: number;
}

interface ToastData {
  message: string;
  type: 'success' | 'error';
}

function App() {
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'));
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [balance, setBalance] = useState<number>(0);
  const [lockedBalance, setLockedBalance] = useState<number>(0);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [selectedMarket, setSelectedMarket] = useState<Market | null>(null);
  const [orderBook, setOrderBook] = useState<OrderBookData | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [quantity, setQuantity] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const fetchWithAuth = useCallback(async (url: string, options: RequestInit = {}) => {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    const response = await fetch(url, { ...options, headers });
    if (response.status === 401) {
      setToken(null);
      localStorage.removeItem('token');
      throw new Error('Session expired');
    }
    return response;
  }, [token]);

  const connectWallet = async () => {
    if (typeof window.ethereum === 'undefined') {
      showToast('Please install MetaMask', 'error');
      return;
    }

    try {
      setLoading(true);
      const provider = new BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const address = await signer.getAddress();

      const challengeRes = await fetch('/api/auth/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ walletAddress: address }),
      });
      const challenge = await challengeRes.json();

      const signature = await signer.signMessage(challenge.message);

      const verifyRes = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          walletAddress: address,
          signature,
          nonce: challenge.nonce,
        }),
      });

      if (!verifyRes.ok) {
        throw new Error('Authentication failed');
      }

      const session = await verifyRes.json();
      setToken(session.token);
      setWalletAddress(session.walletAddress);
      localStorage.setItem('token', session.token);
      showToast('Connected successfully', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const disconnect = async () => {
    if (token) {
      await fetchWithAuth('/api/auth/logout', { method: 'POST' });
    }
    setToken(null);
    setWalletAddress(null);
    localStorage.removeItem('token');
  };

  const fetchBalance = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetchWithAuth('/api/account/balance');
      const data = await res.json();
      setBalance(data.balance);
      setLockedBalance(data.lockedBalance);
    } catch (err) {
      console.error('Error fetching balance:', err);
    }
  }, [token, fetchWithAuth]);

  const fetchMarkets = useCallback(async () => {
    try {
      const res = await fetch('/api/markets');
      const data = await res.json();
      setMarkets(data);
    } catch (err) {
      console.error('Error fetching markets:', err);
    }
  }, []);

  const fetchOrderBook = useCallback(async (marketId: string) => {
    try {
      const res = await fetch(`/api/markets/${marketId}/orderbook`);
      const data = await res.json();
      setOrderBook(data);
    } catch (err) {
      console.error('Error fetching order book:', err);
    }
  }, []);

  const fetchPositions = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetchWithAuth('/api/account/positions');
      const data = await res.json();
      setPositions(data);
    } catch (err) {
      console.error('Error fetching positions:', err);
    }
  }, [token, fetchWithAuth]);

  const placeOrder = async () => {
    if (!selectedMarket || !quantity || !orderBook) return;

    const bestPrice = side === 'BUY'
      ? orderBook.asks[0]?.price
      : orderBook.bids[0]?.price;

    if (!bestPrice) {
      showToast('No liquidity available', 'error');
      return;
    }

    setLoading(true);
    try {
      const res = await fetchWithAuth('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          marketId: selectedMarket.id,
          side,
          quantity: parseFloat(quantity),
          expectedPrice: bestPrice,
        }),
      });

      const result = await res.json();

      if (result.status === 'REQUOTE') {
        showToast(`Price moved to ${result.newPrice}. Please try again.`, 'error');
        await fetchOrderBook(selectedMarket.id);
      } else if (result.status === 'FAILED') {
        showToast(result.error || 'Order failed', 'error');
      } else {
        showToast(`Order ${result.status.toLowerCase()}!`, 'success');
        setQuantity('');
        fetchBalance();
        fetchPositions();
      }
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const testDeposit = async () => {
    try {
      await fetchWithAuth('/api/account/deposit', {
        method: 'POST',
        body: JSON.stringify({ amount: 1000 }),
      });
      showToast('Deposited 1000 USDC', 'success');
      fetchBalance();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  useEffect(() => {
    fetchMarkets();
    if (token) {
      fetchBalance();
      fetchPositions();
    }
  }, [token, fetchMarkets, fetchBalance, fetchPositions]);

  useEffect(() => {
    if (selectedMarket) {
      fetchOrderBook(selectedMarket.id);
      const interval = setInterval(() => fetchOrderBook(selectedMarket.id), 2000);
      return () => clearInterval(interval);
    }
  }, [selectedMarket, fetchOrderBook]);

  const availableBalance = balance - lockedBalance;
  const bestBid = orderBook?.bids[0]?.price ?? 0;
  const bestAsk = orderBook?.asks[0]?.price ?? 1;

  return (
    <div className="min-h-screen bg-primary">
      <Header
        walletAddress={walletAddress}
        balance={balance}
        onConnect={connectWallet}
        onDisconnect={disconnect}
        loading={loading}
      />

      <main className="max-w-7xl mx-auto px-4 py-6">
        {!token ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="card max-w-md w-full text-center">
              <div className="w-16 h-16 bg-accent/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <svg className="w-8 h-8 text-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold mb-2">Welcome to Betting Aggregator</h2>
              <p className="text-muted mb-6">
                Connect your wallet to start trading on prediction markets
              </p>
              <button
                onClick={connectWallet}
                disabled={loading}
                className="btn btn-primary w-full py-3"
              >
                {loading ? 'Connecting...' : 'Connect Wallet'}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Column - Markets */}
            <div className="lg:col-span-1 space-y-4">
              <div className="card">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-semibold">Markets</h2>
                  <span className="text-xs text-muted">{markets.length} active</span>
                </div>
                <div className="space-y-3">
                  {markets.map((market) => (
                    <MarketCard
                      key={market.id}
                      market={market}
                      yesPrice={orderBook?.marketId === market.id ? bestAsk : 0.5}
                      selected={selectedMarket?.id === market.id}
                      onClick={() => setSelectedMarket(market)}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Middle Column - Order Book & Trade */}
            <div className="lg:col-span-1 space-y-4">
              {selectedMarket ? (
                <>
                  <div className="card">
                    <h3 className="font-semibold text-lg mb-2">{selectedMarket.question}</h3>
                    <p className="text-sm text-muted">{selectedMarket.description}</p>
                  </div>
                  {orderBook && (
                    <OrderBook bids={orderBook.bids} asks={orderBook.asks} />
                  )}
                  <TradePanel
                    side={side}
                    quantity={quantity}
                    bestBid={bestBid}
                    bestAsk={bestAsk}
                    availableBalance={availableBalance}
                    loading={loading}
                    onSideChange={setSide}
                    onQuantityChange={setQuantity}
                    onSubmit={placeOrder}
                  />
                </>
              ) : (
                <div className="card text-center py-12">
                  <p className="text-muted">Select a market to start trading</p>
                </div>
              )}
            </div>

            {/* Right Column - Account */}
            <div className="lg:col-span-1 space-y-4">
              <div className="card">
                <h3 className="font-semibold mb-4">Account</h3>
                <div className="bg-primary-lighter rounded-lg p-4 mb-4">
                  <div className="text-sm text-muted mb-1">Available Balance</div>
                  <div className="text-3xl font-bold">${availableBalance.toFixed(2)}</div>
                  {lockedBalance > 0 && (
                    <div className="text-sm text-muted mt-1">
                      ${lockedBalance.toFixed(2)} locked in orders
                    </div>
                  )}
                </div>
                <button
                  onClick={testDeposit}
                  className="btn btn-yes w-full"
                >
                  Test Deposit $1000
                </button>
              </div>

              <PositionsList positions={positions} markets={markets} />
            </div>
          </div>
        )}
      </main>

      {toast && <Toast message={toast.message} type={toast.type} />}
    </div>
  );
}

export default App;
