import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, Radar, ShieldAlert, Terminal, Zap, ChevronDown, RefreshCw } from 'lucide-react';
import { useGovernance } from '../../store/GovernanceContext';
import { SeverityPill, SpotlightCard } from '../ui/TacticalUI';
import clsx from 'clsx';

export const DriftView: React.FC = () => {
  const { drifts, remediateDrift, simulateDrift, runDriftDetection } = useGovernance();
  const [filter, setFilter] = useState<'ALL' | 'OPEN' | 'RESOLVED'>('OPEN');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const visible = drifts.filter((d) => {
    if (filter === 'OPEN') return !d.resolved;
    if (filter === 'RESOLVED') return d.resolved;
    return true;
  });

  const openCount = drifts.filter((d) => !d.resolved).length;
  const resolvedCount = drifts.filter((d) => d.resolved).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex rounded-xl border border-white/10 bg-[#0a0a0f] p-1 w-fit">
          {[
            { id: 'OPEN' as const, label: `Active (${openCount})` },
            { id: 'RESOLVED' as const, label: `Closed (${resolvedCount})` },
            { id: 'ALL' as const, label: `All (${drifts.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setFilter(t.id)}
              className={clsx(
                'rounded-lg px-4 py-2 text-xs font-semibold transition cursor-pointer',
                filter === t.id ? 'bg-[#ef233c] text-white' : 'text-zinc-400 hover:text-white'
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={runDriftDetection}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-white hover:border-white/30 transition cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Run Real Drift Scan
          </button>
          <button
            onClick={simulateDrift}
            className="btn-sweep inline-flex items-center gap-2 rounded-xl border border-[#f59e0b]/45 bg-[#f59e0b]/12 px-4 py-2 text-xs font-semibold text-[#fbbf24] hover:bg-[#f59e0b]/20 transition cursor-pointer"
          >
            <ShieldAlert className="h-4 w-4" />
            Simulate Exercise
          </button>
        </div>
      </div>

      {/* Drift Alert Feed */}
      <div className="space-y-3.5">
        <AnimatePresence>
          {visible.map((d) => {
            const expanded = expandedId === d.id;
            return (
              <motion.div
                layout
                key={d.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98 }}
              >
                <SpotlightCard
                  glowColor={d.resolved ? 'emerald' : d.severity === 'critical' ? 'crimson' : 'amber'}
                  active={!d.resolved && d.severity === 'critical' && !d.isSimulated}
                  interactive={false}
                  className="p-5"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div
                      onClick={() => setExpandedId(expanded ? null : d.id)}
                      className="flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[10px] text-zinc-500">{d.id}</span>
                        {d.isSimulated && (
                          <span className="rounded border border-[#f59e0b]/45 bg-[#f59e0b]/15 px-2 py-0.5 font-mono text-[9.5px] font-bold text-[#fbbf24]">
                            SIMULATED
                          </span>
                        )}
                        {d.linkedEvidenceId && (
                          <span className="rounded border border-[#ef233c]/45 bg-[#ef233c]/15 px-2 py-0.5 font-mono text-[9.5px] font-bold text-[#ff6b7d]">
                            CLAIM VS PROOF
                          </span>
                        )}
                        {d.resolved ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#10b981]/35 bg-[#10b981]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#34d399]">
                            <CheckCircle2 className="h-3 w-3" />{' '}
                            {d.externalVerified ? 'EXTERNAL VERIFIED' : d.isSimulated ? 'SIM CLOSED' : 'PENDING EXT VERIFY'}
                          </span>
                        ) : (
                          <SeverityPill severity={d.severity} />
                        )}
                        <span className="rounded border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[9.5px] text-zinc-300">
                          {d.framework} · {d.clause}
                        </span>
                        <span className="font-mono text-[10px] text-zinc-600">
                          · {new Date(d.detectedAt).toLocaleString('en-IN')}
                        </span>
                      </div>

                      <h3 className="mt-2 font-display text-base font-semibold text-white">{d.title}</h3>
                      <p className="mt-1 text-xs text-zinc-400">{d.description}</p>
                      {d.resolved && d.remediationNote && (
                        <p className="mt-1.5 font-mono text-[10.5px] text-[#fbbf24]">{d.remediationNote}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="font-mono text-[9px] uppercase tracking-wider text-zinc-500">
                          Exposure
                        </div>
                        <div
                          className={clsx(
                            'font-mono text-sm font-bold tabular-nums',
                            d.resolved ? 'text-zinc-500 line-through' : 'text-[#ff6b7d]'
                          )}
                        >
                          ₹{d.penaltyExposureCr} Cr
                        </div>
                      </div>

                      {!d.resolved && (
                        <button
                          onClick={() => remediateDrift(d.id)}
                          className="btn-sweep inline-flex items-center gap-1.5 rounded-xl bg-[#10b981] px-4 py-2.5 text-xs font-semibold text-[#04140d] hover:bg-[#34d399] transition active:scale-[0.97] cursor-pointer"
                        >
                          <Zap className="h-3.5 w-3.5" />
                          {d.isSimulated ? 'Close Drill' : 'Log Internal Fix'}
                        </button>
                      )}

                      <button
                        onClick={() => setExpandedId(expanded ? null : d.id)}
                        className="rounded-lg border border-white/10 bg-white/[0.04] p-2 text-zinc-400 hover:text-white cursor-pointer"
                        aria-label="Toggle guidance"
                      >
                        <ChevronDown className={clsx('h-4 w-4 transition-transform', expanded && 'rotate-180')} />
                      </button>
                    </div>
                  </div>

                  <AnimatePresence>
                    {expanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="mt-4 rounded-xl border border-white/10 bg-[#040406] p-4 font-mono text-[11px]">
                          <div className="flex items-center justify-between text-[10px] text-zinc-500 mb-2">
                            <span className="flex items-center gap-1.5">
                              <Terminal className="h-3.5 w-3.5 text-[#ef233c]" />
                              Manual Remediation Guidance · Target: {d.source}
                            </span>
                            <span className="text-[#fbbf24]">NOT AUTO-EXECUTED</span>
                          </div>
                          <code className="text-[#34d399] break-all">{d.remediationCmd}</code>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </SpotlightCard>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {visible.length === 0 && (
          <SpotlightCard className="p-10 text-center">
            <Radar className="h-8 w-8 text-zinc-500 mx-auto mb-3" />
            <div className="font-display text-base font-semibold text-white">No drift alerts in this view</div>
            <p className="text-xs text-zinc-400 mt-1">
              Click “Run Real Drift Scan” to evaluate registered assets, vendors, and consents — or
              start a labeled “Simulate Exercise” drill.
            </p>
          </SpotlightCard>
        )}
      </div>
    </div>
  );
};
