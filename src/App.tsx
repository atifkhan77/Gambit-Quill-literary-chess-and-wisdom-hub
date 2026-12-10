import { Feather, Loader2 } from 'lucide-react';
import { lazy, Suspense, useEffect } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { Navbar } from './components/Navbar';
import { AuthProvider } from './context/AuthContext';
import { GameProvider } from './context/GameContext';
import { useAuth } from './context/useAuth';
import { useGame } from './context/useGame';

const SanctuaryDashboard = lazy(() =>
  import('./components/SanctuaryDashboard').then((m) => ({ default: m.SanctuaryDashboard }))
);
const ChessArena = lazy(() =>
  import('./components/ChessArena').then((m) => ({ default: m.ChessArena }))
);
const TacticsTrainer = lazy(() =>
  import('./components/TacticsTrainer').then((m) => ({ default: m.TacticsTrainer }))
);
const LibraryReader = lazy(() =>
  import('./components/LibraryReader').then((m) => ({ default: m.LibraryReader }))
);
const QuoteVault = lazy(() =>
  import('./components/QuoteVault').then((m) => ({ default: m.QuoteVault }))
);

function TabLoadingFallback() {
  return (
    <div className="flex items-center justify-center py-20 text-sm font-medium text-stone-600">
      <Loader2 className="mr-2 h-4 w-4 animate-spin text-amber-700" />
      <span>Loading view...</span>
    </div>
  );
}

function MainView() {
  const { activeTab } = useGame();

  // Warm lightweight tab chunks once idle so instant offline tab switches never fail
  useEffect(() => {
    const warmTabs = () => {
      void import('./components/ChessArena');
      void import('./components/LibraryReader');
      void import('./components/TacticsTrainer');
      void import('./components/QuoteVault');
    };
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(warmTabs, { timeout: 1500 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warmTabs, 300);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen bg-[#faf6ef] text-[#2c221b] flex flex-col">
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={<TabLoadingFallback />}>
          {activeTab === 'sanctuary' && <SanctuaryDashboard />}
          {activeTab === 'chess' && <ChessArena />}
          {activeTab === 'tactics' && <TacticsTrainer />}
          {activeTab === 'library' && <LibraryReader />}
          {activeTab === 'quotes' && <QuoteVault />}
        </Suspense>
      </main>
    </div>
  );
}

function AuthGate() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#1f1813] text-amber-100 flex flex-col items-center justify-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-800 text-white">
          <Feather className="h-6 w-6" />
        </div>
        <div className="flex items-center gap-2 text-sm font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
          <span>Opening your private sanctuary...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  return (
    <GameProvider key={user.id} user={user}>
      <MainView />
    </GameProvider>
  );
}

export function App() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
}

export default App;
