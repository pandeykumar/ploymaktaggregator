interface Position {
  id: string;
  marketId: string;
  side: 'YES' | 'NO';
  quantity: number;
  averagePrice: number;
}

interface Market {
  id: string;
  question: string;
}

interface PositionsListProps {
  positions: Position[];
  markets: Market[];
}

export function PositionsList({ positions, markets }: PositionsListProps) {
  if (positions.length === 0) {
    return (
      <div className="card">
        <h3 className="font-semibold mb-4">Your Positions</h3>
        <div className="text-center py-8 text-muted">
          <p>No positions yet</p>
          <p className="text-sm mt-1">Trade on a market to open a position</p>
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <h3 className="font-semibold mb-4">Your Positions</h3>
      <div className="space-y-3">
        {positions.map((pos) => {
          const market = markets.find((m) => m.id === pos.marketId);
          const value = pos.quantity * pos.averagePrice;

          return (
            <div
              key={pos.id}
              className="flex items-center justify-between p-3 bg-primary-lighter rounded-lg"
            >
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">
                  {market?.question || 'Unknown market'}
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <span className={`text-xs px-2 py-0.5 rounded ${pos.side === 'YES' ? 'bg-yes/20 text-yes' : 'bg-no/20 text-no'}`}>
                    {pos.side}
                  </span>
                  <span className="text-xs text-muted">
                    @ ${pos.averagePrice.toFixed(2)}
                  </span>
                </div>
              </div>
              <div className="text-right ml-4">
                <p className="font-semibold">{pos.quantity}</p>
                <p className="text-xs text-muted">shares</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
