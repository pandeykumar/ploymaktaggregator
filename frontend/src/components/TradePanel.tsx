interface TradePanelProps {
  side: 'BUY' | 'SELL';
  quantity: string;
  bestBid: number;
  bestAsk: number;
  availableBalance: number;
  loading: boolean;
  onSideChange: (side: 'BUY' | 'SELL') => void;
  onQuantityChange: (qty: string) => void;
  onSubmit: () => void;
}

export function TradePanel({
  side,
  quantity,
  bestBid,
  bestAsk,
  availableBalance,
  loading,
  onSideChange,
  onQuantityChange,
  onSubmit,
}: TradePanelProps) {
  const price = side === 'BUY' ? bestAsk : bestBid;
  const cost = parseFloat(quantity || '0') * price;
  const canAfford = cost <= availableBalance;

  return (
    <div className="card">
      <h3 className="font-semibold mb-4">Trade</h3>

      {/* Side Selection */}
      <div className="grid grid-cols-2 gap-2 mb-4">
        <button
          onClick={() => onSideChange('BUY')}
          className={`py-4 rounded-lg font-semibold text-lg transition-all ${
            side === 'BUY'
              ? 'bg-yes text-white'
              : 'bg-primary-lighter text-muted hover:text-white'
          }`}
        >
          <div>Yes</div>
          <div className="text-sm font-normal opacity-80">${bestAsk.toFixed(2)}</div>
        </button>
        <button
          onClick={() => onSideChange('SELL')}
          className={`py-4 rounded-lg font-semibold text-lg transition-all ${
            side === 'SELL'
              ? 'bg-no text-white'
              : 'bg-primary-lighter text-muted hover:text-white'
          }`}
        >
          <div>No</div>
          <div className="text-sm font-normal opacity-80">${bestBid.toFixed(2)}</div>
        </button>
      </div>

      {/* Quantity Input */}
      <div className="mb-4">
        <label className="block text-sm text-muted mb-2">Shares</label>
        <div className="flex gap-2">
          <input
            type="number"
            value={quantity}
            onChange={(e) => onQuantityChange(e.target.value)}
            placeholder="0"
            min="1"
            className="input flex-1"
          />
          <button
            onClick={() => onQuantityChange(Math.floor(availableBalance / price).toString())}
            className="px-3 py-2 bg-primary-lighter rounded-lg text-sm text-muted hover:text-white transition-colors"
          >
            Max
          </button>
        </div>
      </div>

      {/* Cost Summary */}
      <div className="bg-primary-lighter rounded-lg p-3 mb-4">
        <div className="flex justify-between text-sm mb-1">
          <span className="text-muted">Price</span>
          <span>${price.toFixed(2)}</span>
        </div>
        <div className="flex justify-between text-sm mb-1">
          <span className="text-muted">Shares</span>
          <span>{quantity || '0'}</span>
        </div>
        <div className="flex justify-between font-medium pt-2 border-t border-border">
          <span>Total Cost</span>
          <span className={!canAfford && cost > 0 ? 'text-no' : ''}>${cost.toFixed(2)}</span>
        </div>
      </div>

      {/* Potential Return */}
      {parseFloat(quantity) > 0 && (
        <div className="text-sm text-muted mb-4 text-center">
          Potential return: <span className="text-yes font-medium">${parseFloat(quantity).toFixed(2)}</span> if {side === 'BUY' ? 'Yes' : 'No'}
        </div>
      )}

      {/* Submit Button */}
      <button
        onClick={onSubmit}
        disabled={loading || !quantity || parseFloat(quantity) <= 0 || !canAfford}
        className={`w-full py-4 rounded-lg font-semibold text-lg transition-all ${
          side === 'BUY' ? 'btn-yes' : 'btn-no'
        } disabled:opacity-50 disabled:cursor-not-allowed`}
      >
        {loading ? 'Processing...' : `${side === 'BUY' ? 'Buy Yes' : 'Buy No'} · $${cost.toFixed(2)}`}
      </button>

      {!canAfford && cost > 0 && (
        <p className="text-no text-sm text-center mt-2">Insufficient balance</p>
      )}
    </div>
  );
}
