interface Market {
  id: string;
  question: string;
  endDate: number;
}

interface MarketCardProps {
  market: Market;
  yesPrice: number;
  selected: boolean;
  onClick: () => void;
}

export function MarketCard({ market, yesPrice, selected, onClick }: MarketCardProps) {
  const probability = Math.round(yesPrice * 100);
  const endDate = new Date(market.endDate);
  const isExpiringSoon = endDate.getTime() - Date.now() < 7 * 24 * 60 * 60 * 1000;

  return (
    <div
      onClick={onClick}
      className={`card cursor-pointer transition-all hover:border-accent ${
        selected ? 'border-accent bg-primary-lighter' : ''
      }`}
    >
      <div className="flex justify-between items-start gap-4">
        <h3 className="font-medium text-sm sm:text-base leading-tight flex-1">
          {market.question}
        </h3>
        <div className="flex flex-col items-end">
          <div className={`text-2xl font-bold ${probability >= 50 ? 'text-yes' : 'text-no'}`}>
            {probability}%
          </div>
          <span className="text-xs text-muted">YES</span>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className={`text-xs px-2 py-1 rounded ${isExpiringSoon ? 'bg-no/20 text-no' : 'bg-primary-lighter text-muted'}`}>
            {endDate.toLocaleDateString()}
          </span>
        </div>

        <div className="flex gap-1">
          <div className="h-1.5 rounded-full bg-yes" style={{ width: `${probability}px`, maxWidth: '60px' }}></div>
          <div className="h-1.5 rounded-full bg-no" style={{ width: `${100 - probability}px`, maxWidth: '60px' }}></div>
        </div>
      </div>
    </div>
  );
}
