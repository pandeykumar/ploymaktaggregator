interface PriceLevel {
  price: number;
  quantity: number;
}

interface OrderBookProps {
  bids: PriceLevel[];
  asks: PriceLevel[];
}

export function OrderBook({ bids, asks }: OrderBookProps) {
  const maxQuantity = Math.max(
    ...bids.map(b => b.quantity),
    ...asks.map(a => a.quantity),
    1
  );

  const spread = asks[0] && bids[0] ? asks[0].price - bids[0].price : 0;

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold">Order Book</h3>
        <span className="text-xs text-muted">
          Spread: ${spread.toFixed(2)}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* Bids (Buy orders) */}
        <div>
          <div className="text-xs text-yes font-medium mb-2 uppercase tracking-wide">
            Bids
          </div>
          <div className="space-y-1">
            {bids.slice(0, 5).map((level, i) => (
              <div key={i} className="relative">
                <div
                  className="absolute inset-y-0 right-0 bg-yes/10 rounded"
                  style={{ width: `${(level.quantity / maxQuantity) * 100}%` }}
                />
                <div className="relative flex justify-between py-1 px-2 text-sm">
                  <span className="font-mono text-yes">${level.price.toFixed(2)}</span>
                  <span className="text-muted">{level.quantity.toFixed(0)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Asks (Sell orders) */}
        <div>
          <div className="text-xs text-no font-medium mb-2 uppercase tracking-wide">
            Asks
          </div>
          <div className="space-y-1">
            {asks.slice(0, 5).map((level, i) => (
              <div key={i} className="relative">
                <div
                  className="absolute inset-y-0 left-0 bg-no/10 rounded"
                  style={{ width: `${(level.quantity / maxQuantity) * 100}%` }}
                />
                <div className="relative flex justify-between py-1 px-2 text-sm">
                  <span className="font-mono text-no">${level.price.toFixed(2)}</span>
                  <span className="text-muted">{level.quantity.toFixed(0)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
