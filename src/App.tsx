import React, { useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { GovernanceProvider, useGovernance } from './store/GovernanceContext';
import type { ConsoleView } from './types/governance';
import { LandingShowcase } from './components/landing/LandingShowcase';
import { ConsoleShell } from './components/console/ConsoleShell';
import { OverviewView } from './components/console/OverviewView';
import { InventoryView } from './components/console/InventoryView';
import { LineageView } from './components/console/LineageView';
import { ConsentView } from './components/console/ConsentView';
import { VendorsView } from './components/console/VendorsView';
import { DriftView } from './components/console/DriftView';
import { IncidentsView } from './components/console/IncidentsView';
import { MatrixView } from './components/console/MatrixView';
import { CopilotView } from './components/console/CopilotView';
import { ReportsView } from './components/console/ReportsView';
import { AuthGate } from './components/auth/AuthGate';
import { ToastViewport } from './components/ui/TacticalUI';

const AppContent: React.FC = () => {
  const [mode, setMode] = useState<'landing' | 'console'>('landing');
  const [view, setView] = useState<ConsoleView>('overview');
  const { toasts, dismissToast, authLoading, isAuthenticated } = useGovernance();

  const launchConsole = (target: ConsoleView = 'overview') => {
    setView(target);
    setMode('console');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderView = () => {
    switch (view) {
      case 'overview':
        return <OverviewView onNavigate={setView} />;
      case 'inventory':
        return <InventoryView />;
      case 'lineage':
        return <LineageView />;
      case 'consent':
        return <ConsentView />;
      case 'vendors':
        return <VendorsView />;
      case 'drift':
        return <DriftView />;
      case 'incidents':
        return <IncidentsView />;
      case 'matrix':
        return <MatrixView />;
      case 'copilot':
        return <CopilotView onNavigate={setView} />;
      case 'reports':
        return <ReportsView />;
      default:
        return <OverviewView onNavigate={setView} />;
    }
  };

  return (
    <>
      {mode === 'landing' ? (
        <LandingShowcase onLaunchConsole={launchConsole} />
      ) : authLoading ? (
        <div className="min-h-screen bg-[#040406] flex items-center justify-center">
          <div className="font-mono text-xs uppercase tracking-[0.22em] text-zinc-400 animate-pulse">
            Verifying Session...
          </div>
        </div>
      ) : !isAuthenticated ? (
        <AuthGate onBack={() => setMode('landing')} />
      ) : (
        <ConsoleShell
          activeView={view}
          onChangeView={setView}
          onBackToShowcase={() => {
            setMode('landing');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          {renderView()}
        </ConsoleShell>
      )}
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </>
  );
};

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <GovernanceProvider>
        <AppContent />
      </GovernanceProvider>
    </MotionConfig>
  );
}

export default App;
