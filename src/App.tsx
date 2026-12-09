import { Feather, Loader2 } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { ChessArena } from './components/ChessArena';
import { LibraryReader } from './components/LibraryReader';
import { Navbar } from './components/Navbar';
import { QuoteVault } from './components/QuoteVault';
import { SanctuaryDashboard } from './components/SanctuaryDashboard';
import { TacticsTrainer } from './components/TacticsTrainer';
import { AuthProvider } from './context/AuthContext';
import { GameProvider } from './context/GameContext';
import { useAuth } from './context/useAuth';
import { useGame } from './context/useGame';

function MainView() {
  const { activeTab } = useGame();

  return (
    <div className="min-h-screen bg-[#faf6ef] text-[#2c221b] flex flex-col">
      <Navbar />
      <main className="flex-1">
        {activeTab === 'sanctuary' && <SanctuaryDashboard />}
        {activeTab === 'chess' && <ChessArena />}
        {activeTab === 'tactics' && <TacticsTrainer />}
        {activeTab === 'library' && <LibraryReader />}
        {activeTab === 'quotes' && <QuoteVault />}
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
