import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  Database,
  GitBranch,
  UserCheck,
  Building2,
  Radar,
  Siren,
  Scale,
  Sparkles,
  FileBarChart2,
  Search,
  RotateCcw,
  LogOut,
  Menu,
  X,
  ArrowLeft,
  ShieldAlert,
  Command,
  ChevronDown,
} from 'lucide-react';
import clsx from 'clsx';
import type { ConsoleView } from '../../types/governance';
import { useGovernance } from '../../store/GovernanceContext';
import { AnimatedNumber, DefconBadge, PramaanixLogo } from '../ui/TacticalUI';

interface ConsoleShellProps {
  activeView: ConsoleView;
  onChangeView: (view: ConsoleView) => void;
  onBackToShowcase: () => void;
  children: React.ReactNode;
}

export const NAV_ITEMS: Array<{
  id: ConsoleView;
  label: string;
  section: string;
  icon: React.FC<{ className?: string }>;
  badgeKey?: 'openDrifts' | 'highRiskVendors' | 'pendingDsrs' | 'activeIncidents';
}> = [
  { id: 'overview', label: 'Command Overview', section: 'Core', icon: LayoutDashboard },
  { id: 'inventory', label: 'PII Inventory & Scan', section: 'Discovery', icon: Database },
  { id: 'lineage', label: 'Data Flow Lineage', section: 'Discovery', icon: GitBranch },
  { id: 'consent', label: 'Consent & Rights', section: 'Privacy Ops', icon: UserCheck, badgeKey: 'pendingDsrs' },
  { id: 'vendors', label: 'Vendor Risk (TPRM)', section: 'Privacy Ops', icon: Building2, badgeKey: 'highRiskVendors' },
  { id: 'drift', label: 'Drift Radar', section: 'Risk & Defense', icon: Radar, badgeKey: 'openDrifts' },
  { id: 'incidents', label: 'CERT-In & Incidents', section: 'Risk & Defense', icon: Siren, badgeKey: 'activeIncidents' },
  { id: 'matrix', label: 'Regulatory Matrix', section: 'Governance', icon: Scale },
  { id: 'copilot', label: 'Pramaanix Oracle AI', section: 'Governance', icon: Sparkles },
  { id: 'reports', label: 'Readiness Reports', section: 'Governance', icon: FileBarChart2 },
];

export const ConsoleShell: React.FC<ConsoleShellProps> = ({
  activeView,
  onChangeView,
  onBackToShowcase,
  children,
}) => {
  const { metrics, simulateDrift, logout, organization, user, error, loading, refreshAll } = useGovernance();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [demoToolsOpen, setDemoToolsOpen] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
      if (e.key === 'Escape') {
        setCmdOpen(false);
        setDemoToolsOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const currentMeta = NAV_ITEMS.find((i) => i.id === activeView);
  const filteredCmd = NAV_ITEMS.filter(
    (i) =>
      i.label.toLowerCase().includes(cmdQuery.toLowerCase()) ||
      i.section.toLowerCase().includes(cmdQuery.toLowerCase())
  );

  const sections = ['Core', 'Discovery', 'Privacy Ops', 'Risk & Defense', 'Governance'];

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#07070b] border-r border-white/[0.07]">
      <div className="flex h-16 items-center justify-between px-5 border-b border-white/[0.07]">
        <button onClick={onBackToShowcase} className="cursor-pointer text-left">
          <PramaanixLogo />
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-zinc-400 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Live Org Mini Readout */}
      <div className="px-4 pt-4 pb-2">
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
          <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.18em] text-zinc-500">
            <span>Monitored Entity</span>
            <span className="text-[#34d399]">{user?.role?.toUpperCase() || 'ACTIVE'}</span>
          </div>
          <div className="mt-1 text-xs font-semibold text-white truncate">
            {organization?.name || 'Organization Workspace'}
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[10px] font-mono text-zinc-400">
            <span>Internal Score</span>
            <span
              className={clsx(
                'font-bold',
                metrics.overallScore === null
                  ? 'text-zinc-500'
                  : metrics.overallScore >= 80
                  ? 'text-[#34d399]'
                  : metrics.overallScore >= 62
                  ? 'text-[#fbbf24]'
                  : 'text-[#ff5c70]'
              )}
            >
              {metrics.overallScore === null ? '—' : `${metrics.overallScore}%`}
            </span>
          </div>
          <div className="mt-1 h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
            <motion.div
              className="h-full rounded-full"
              animate={{
                width: `${metrics.overallScore ?? 0}%`,
                backgroundColor:
                  metrics.overallScore === null
                    ? '#52525b'
                    : metrics.overallScore >= 80
                    ? '#10b981'
                    : metrics.overallScore >= 62
                    ? '#f59e0b'
                    : '#ef233c',
              }}
              transition={{ duration: 0.5 }}
            />
          </div>
        </div>
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
        {sections.map((section) => {
          const items = NAV_ITEMS.filter((i) => i.section === section);
          return (
            <div key={section}>
              <div className="px-3 mb-1.5 font-mono text-[9px] uppercase tracking-[0.2em] text-zinc-600">
                {section}
              </div>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  const badgeVal = item.badgeKey ? metrics[item.badgeKey] : 0;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        onChangeView(item.id);
                        setMobileOpen(false);
                      }}
                      className={clsx(
                        'relative w-full flex items-center justify-between rounded-lg px-3 py-2 text-[12.5px] font-medium transition cursor-pointer',
                        active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
                      )}
                    >
                      {active && (
                        <motion.div
                          layoutId="consoleNavActive"
                          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                          className="absolute inset-0 rounded-lg border border-white/[0.12] bg-gradient-to-r from-[#ef233c]/18 via-white/[0.04] to-transparent"
                        />
                      )}
                      <div className="relative z-10 flex items-center gap-2.5">
                        <Icon
                          className={clsx(
                            'h-4 w-4 shrink-0',
                            active ? 'text-[#ef233c]' : 'text-zinc-500'
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                      </div>
                      {badgeVal > 0 && (
                        <span
                          className={clsx(
                            'relative z-10 rounded-md px-1.5 py-0.5 font-mono text-[9.5px] font-bold',
                            item.id === 'drift' || item.id === 'incidents'
                              ? 'bg-[#ef233c]/20 text-[#ff6b7d]'
                              : 'bg-white/[0.08] text-zinc-300'
                          )}
                        >
                          {badgeVal}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Bottom Controls */}
      <div className="border-t border-white/[0.07] p-3 space-y-2">
        <button
          onClick={onBackToShowcase}
          className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-zinc-400 hover:text-white hover:bg-white/[0.04] transition cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Executive Showcase
        </button>
        <button
          onClick={refreshAll}
          className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-zinc-400 hover:text-white hover:bg-white/[0.04] transition cursor-pointer"
        >
          <RotateCcw className={clsx('h-3.5 w-3.5', loading && 'animate-spin')} />
          Sync Live Telemetry
        </button>
        <button
          onClick={logout}
          className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-zinc-500 hover:text-[#ff6b7d] hover:bg-white/[0.03] transition cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#040406] text-[#f2f2f5] flex">
      {/* Subtle fixed background grid */}
      <div className="fixed inset-0 doomsday-grid-fine opacity-65 pointer-events-none no-print" />
      <div className="fixed top-[-200px] right-[-100px] w-[620px] h-[420px] rounded-full bg-[#ef233c]/[0.05] blur-[140px] pointer-events-none no-print" />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 sticky top-0 h-screen z-30 no-print">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm lg:hidden"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 330, damping: 32 }}
              className="fixed left-0 top-0 bottom-0 z-50 w-[264px] lg:hidden"
            >
              {SidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        {/* Top Command Header */}
        <header className="sticky top-0 z-20 h-16 border-b border-white/[0.07] bg-[#040406]/85 backdrop-blur-xl px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg border border-white/10 bg-white/[0.04] p-2 text-zinc-300 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-zinc-500">
                {currentMeta?.section} // Live Console
              </div>
              <h1 className="font-display text-base sm:text-lg font-semibold text-white truncate">
                {currentMeta?.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              onClick={() => setCmdOpen(true)}
              className="hidden md:flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-400 hover:border-white/25 hover:text-white transition cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Jump...</span>
              <kbd className="ml-2 flex items-center gap-0.5 rounded border border-white/12 bg-black/50 px-1.5 py-0.5 font-mono text-[9px] text-zinc-400">
                <Command className="h-2.5 w-2.5" />K
              </kbd>
            </button>

            <div className="hidden xl:flex items-center gap-2 rounded-lg border border-[#ef233c]/30 bg-[#ef233c]/[0.08] px-3 py-1.5 font-mono text-[11px]">
              <span className="text-[#ff7d8d] uppercase text-[9.5px] tracking-wider">Exposure</span>
              <span className="font-bold text-white tabular-nums">
                {metrics.hasData ? <>₹<AnimatedNumber value={metrics.penaltyExposureCr} /> Cr</> : 'Not assessed'}
              </span>
            </div>

            <div className="hidden sm:flex">
              <DefconBadge
                level={metrics.defconLevel}
                label={metrics.defconLabel}
                tone={metrics.defconTone}
                compact
              />
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setDemoToolsOpen((open) => !open)}
                className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-[11px] font-semibold text-zinc-300 hover:border-white/30 hover:text-white transition cursor-pointer"
                aria-expanded={demoToolsOpen}
              >
                <span className="hidden sm:inline">Demo tools</span>
                <ChevronDown className={clsx('h-3.5 w-3.5 transition', demoToolsOpen && 'rotate-180')} />
              </button>
              {demoToolsOpen && (
                <div className="absolute right-0 top-full mt-2 w-52 rounded-xl border border-white/15 bg-[#0a0a10] p-2 shadow-2xl">
                  <button
                    type="button"
                    onClick={() => {
                      setDemoToolsOpen(false);
                      void simulateDrift();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
                  >
                    <ShieldAlert className="h-3.5 w-3.5 text-[#ef233c]" />
                    Simulate drift
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Animated View Outlet */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {error && (
            <div className="mb-5 rounded-xl border border-[#ef233c]/40 bg-[#ef233c]/10 px-4 py-3 text-xs text-[#ff8594] flex items-center justify-between gap-3">
              <span>API Error: {error}</span>
              <button
                onClick={refreshAll}
                className="rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1 font-mono text-[10px] text-white cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Global Ctrl+K Command Palette */}
      <AnimatePresence>
        {cmdOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCmdOpen(false)}
              className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: -16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -10 }}
              transition={{ duration: 0.18 }}
              className="fixed left-1/2 top-[16%] z-[61] w-[92vw] max-w-lg -translate-x-1/2 rounded-2xl border border-white/15 bg-[#0a0a10] shadow-2xl overflow-hidden"
            >
              <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
                <Search className="h-4 w-4 text-zinc-500" />
                <input
                  autoFocus
                  value={cmdQuery}
                  onChange={(e) => setCmdQuery(e.target.value)}
                  placeholder="Jump to module, scanner, drift radar, report..."
                  className="flex-1 bg-transparent text-sm text-white placeholder-zinc-500 outline-none"
                />
                <span className="font-mono text-[10px] text-zinc-500">ESC</span>
              </div>
              <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
                {filteredCmd.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        onChangeView(item.id);
                        setCmdOpen(false);
                        setCmdQuery('');
                      }}
                      className="w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs text-zinc-200 hover:bg-white/[0.06] hover:text-white transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <Icon className="h-4 w-4 text-[#ef233c]" />
                        <span className="font-medium">{item.label}</span>
                      </div>
                      <span className="font-mono text-[9.5px] uppercase tracking-wider text-zinc-500">
                        {item.section}
                      </span>
                    </button>
                  );
                })}
                {filteredCmd.length === 0 && (
                  <div className="py-8 text-center text-xs text-zinc-500">
                    No matching modules found.
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
