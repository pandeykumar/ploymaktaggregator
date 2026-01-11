interface HeaderProps {
  walletAddress: string | null;
  balance: number;
  onConnect: () => void;
  onDisconnect: () => void;
  loading: boolean;
}

export function Header({ walletAddress, balance, onConnect, onDisconnect, loading }: HeaderProps) {
  return (
    <header className="border-b border-border">
      <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-accent rounded-lg flex items-center justify-center">
            <span className="text-white font-bold text-sm">BA</span>
          </div>
          <h1 className="text-xl font-semibold">Betting Aggregator</h1>
        </div>

        <div className="flex items-center gap-4">
          {walletAddress ? (
            <>
              <div className="hidden sm:flex items-center gap-2 bg-primary-lighter px-3 py-2 rounded-lg">
                <span className="text-muted text-sm">Balance:</span>
                <span className="font-medium">${balance.toFixed(2)}</span>
              </div>
              <div className="flex items-center gap-2 bg-primary-lighter px-3 py-2 rounded-full">
                <div className="w-2 h-2 bg-yes rounded-full"></div>
                <span className="text-sm font-mono">
                  {walletAddress.slice(0, 6)}...{walletAddress.slice(-4)}
                </span>
              </div>
              <button
                onClick={onDisconnect}
                className="btn btn-primary text-sm"
              >
                Disconnect
              </button>
            </>
          ) : (
            <button
              onClick={onConnect}
              disabled={loading}
              className="btn btn-primary"
            >
              {loading ? 'Connecting...' : 'Connect Wallet'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
