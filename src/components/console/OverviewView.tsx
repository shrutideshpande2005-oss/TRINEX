import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Database,
  Radar,
  ShieldAlert,
  Siren,
  Zap,
  Info,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useGovernance } from '../../store/GovernanceContext';
import type { ConsoleView } from '../../types/governance';
import {
  AnimatedNumber,
  ReadinessDial,
  SeverityPill,
  SpotlightCard,
} from '../ui/TacticalUI';
import clsx from 'clsx';
import dpdpS5SampleUrl from '../../../demo_evidence/DPDP-S5_pass.json?url';

export const OverviewView: React.FC<{ onNavigate: (v: ConsoleView) => void }> = ({ onNavigate }) => {
  const { metrics, drifts, vendors, assets, history, remediateDrift, vendorRiskScore, runAssessmentNow, user } =
    useGovernance();
  const [assessmentRunning, setAssessmentRunning] = React.useState(false);
  const canRunAssessment = ['admin', 'dpo', 'security_engineer'].includes(user?.role || '');
  const assessmentChanges = metrics.assessmentChanges;
  const notTested = metrics.evidenceCoverage === 0;

  const openDrifts = drifts.filter((d) => !d.resolved);
  const topFixes = [...openDrifts].sort((a, b) => b.penaltyExposureCr - a.penaltyExposureCr).slice(0, 4);

  const exposureData = [
    {
      name: 'Sec 8(5) Security',
      cr:
        openDrifts.filter((d) => d.clause.includes('8(5)')).reduce((s, d) => s + d.penaltyExposureCr, 0) +
        metrics.unencryptedAssets * 18,
      color: '#ef233c',
    },
    {
      name: 'Sec 9 Minors',
      cr: openDrifts.filter((d) => d.clause.includes('9')).reduce((s, d) => s + d.penaltyExposureCr, 0),
      color: '#ff5c70',
    },
    {
      name: 'Sec 8(2) Vendors',
      cr: metrics.highRiskVendors * 22,
      color: '#f59e0b',
    },
    {
      name: 'Sec 6 Consent',
      cr:
        metrics.darkPatternsCount * 15 +
        openDrifts.filter((d) => d.clause.includes('6(')).reduce((s, d) => s + d.penaltyExposureCr, 0),
      color: '#fbbf24',
    },
    {
      name: 'CERT-In 70B(6)',
      cr: openDrifts.filter((d) => d.framework === 'CERT-In 2022').reduce((s, d) => s + d.penaltyExposureCr, 0),
      color: '#10b981',
    },
  ];

  const matrixRows = ['Critical', 'High', 'Moderate'] as const;
  const matrixCounts = matrixRows.map((sens) => {
    const group = assets.filter((a) => a.sensitivity === sens);
    return {
      sens,
      exposed: group.filter((a) => !a.encrypted || !a.logsInIndia180d).length,
      partial: group.filter((a) => a.encrypted && (!a.consentMapped || !a.ntpSynced)).length,
      locked: group.filter((a) => a.encrypted && a.consentMapped && a.ntpSynced && a.logsInIndia180d).length,
    };
  });

  const riskyVendors = [...vendors].sort((a, b) => vendorRiskScore(b) - vendorRiskScore(a)).slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Start-assessment panel */}
      {notTested && (
        <SpotlightCard glowColor="amber" className="p-6">
          <div className="flex items-start gap-3">
            <Info className="h-5 w-5 text-[#fbbf24] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-xl font-bold text-white">Start assessment</h2>
              <p className="mt-1 text-sm text-zinc-400">Complete these three steps to create the first readiness result.</p>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-3 lg:grid-cols-3">
            <div className="rounded-xl border border-white/[0.10] bg-white/[0.025] p-4">
              <div className="font-mono text-[11px] uppercase text-[#fbbf24]">1. Register systems</div>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">Add your data stores and vendors.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => onNavigate('inventory')} className="rounded-lg bg-[#ef233c] px-3 py-2 text-sm font-semibold text-white">
                  Add data stores
                </button>
                <button onClick={() => onNavigate('vendors')} className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white">
                  Add vendors
                </button>
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.10] bg-white/[0.025] p-4">
              <div className="font-mono text-[11px] uppercase text-[#fbbf24]">2. Add claims and evidence</div>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">Record claims and upload supporting evidence for the controls.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => onNavigate('matrix')} className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white">
                  Open Regulatory Matrix
                </button>
                <a href={dpdpS5SampleUrl} download="DPDP-S5_passing_sample.json" className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-[#34d399]">
                  Download sample
                </a>
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.10] bg-white/[0.025] p-4">
              <div className="font-mono text-[11px] uppercase text-[#fbbf24]">3. Run assessment</div>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">Calculate the readiness score from the claims and evidence already entered.</p>
              {canRunAssessment && (
                <button
                  type="button"
                  disabled={assessmentRunning}
                  onClick={async () => {
                    setAssessmentRunning(true);
                    try {
                      await runAssessmentNow();
                    } finally {
                      setAssessmentRunning(false);
                    }
                  }}
                  className="mt-3 rounded-lg bg-[#ef233c] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {assessmentRunning ? 'Running assessment…' : 'Run assessment'}
                </button>
              )}
            </div>
          </div>
        </SpotlightCard>
      )}

      {/* Top Executive Readiness Banner */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <SpotlightCard
          glowColor={metrics.defconTone === 'emerald' ? 'emerald' : metrics.defconTone === 'neutral' ? 'silver' : 'crimson'}
          className="xl:col-span-5 p-6"
        >
          <div className="flex flex-col sm:flex-row items-center gap-6 h-full justify-between">
            <div className="flex shrink-0 flex-col items-center">
              <ReadinessDial
                score={notTested ? null : metrics.overallScore}
                size={168}
                stroke={12}
                label="Internal"
                sublabel={notTested ? 'Not assessed' : metrics.defconLabel}
              />
              <div className="mt-1 text-[10px] text-zinc-400">
                Evidence coverage: {metrics.evidenceCoverage}%
              </div>
            </div>
            <div className="flex-1 w-full space-y-3.5">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                  Executive Posture
                </div>
                <div className="mt-1 font-display text-lg font-bold text-white">
                  {notTested ? 'Not assessed' : metrics.defconLabel}
                </div>
                <p className="mt-1 text-xs text-zinc-400">
                  {metrics.hasData
                    ? `${(metrics.totalPrincipals / 1_000_000).toFixed(2)}M personal-data records tracked across ${assets.length} stores & ${vendors.length} processors.`
                    : 'No assets or processors registered yet.'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg border border-white/[0.08] bg-white/[0.025] p-2.5">
                  <div className="font-mono text-[9px] uppercase tracking-wider text-zinc-500">DPDP 2023</div>
                  <div className="font-display text-xl font-bold text-white tabular-nums">
                    {notTested || metrics.dpdpScore === null ? 'Not assessed' : <AnimatedNumber value={metrics.dpdpScore} suffix="%" />}
                  </div>
                </div>
                <div className="rounded-lg border border-white/[0.08] bg-white/[0.025] p-2.5">
                  <div className="font-mono text-[9px] uppercase tracking-wider text-zinc-500">CERT-In 2022</div>
                  <div className="font-display text-xl font-bold text-white tabular-nums">
                    {notTested || metrics.certInScore === null ? 'Not assessed' : <AnimatedNumber value={metrics.certInScore} suffix="%" />}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </SpotlightCard>

        {/* 4 KPI Tactical Cards */}
        <div className="xl:col-span-7 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <SpotlightCard
            glowColor="crimson"
            className="p-5 flex flex-col justify-between cursor-pointer"
            onClick={() => onNavigate('drift')}
          >
            <div className="flex items-center justify-between">
              <ShieldAlert className="h-4.5 w-4.5 text-[#ef233c]" />
              <ArrowUpRight className="h-3.5 w-3.5 text-zinc-600" />
            </div>
            <div className="mt-4">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-zinc-500">
                Modeled Exposure
              </div>
              <div className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
                {metrics.hasData ? <>₹<AnimatedNumber value={metrics.penaltyExposureCr} /> Cr</> : 'Not assessed'}
              </div>
              <div className="mt-1 font-mono text-[10px] text-[#ff6b7d]">
                {metrics.criticalDrifts} critical drifts
              </div>
            </div>
          </SpotlightCard>

          <SpotlightCard
            glowColor="amber"
            className="p-5 flex flex-col justify-between cursor-pointer"
            onClick={() => onNavigate('drift')}
          >
            <div className="flex items-center justify-between">
              <Radar className="h-4.5 w-4.5 text-[#f59e0b]" />
              <ArrowUpRight className="h-3.5 w-3.5 text-zinc-600" />
            </div>
            <div className="mt-4">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-zinc-500">
                Active Drifts
              </div>
              <div className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
                <AnimatedNumber value={metrics.openDrifts} />
              </div>
              <div className="mt-1 font-mono text-[10px] text-[#fbbf24]">
                {metrics.claimProofSummary.contradicted || 0} Claim contradicted
              </div>
            </div>
          </SpotlightCard>

          <SpotlightCard
            glowColor="amber"
            className="p-5 flex flex-col justify-between cursor-pointer"
            onClick={() => onNavigate('vendors')}
          >
            <div className="flex items-center justify-between">
              <Building2 className="h-4.5 w-4.5 text-zinc-300" />
              <ArrowUpRight className="h-3.5 w-3.5 text-zinc-600" />
            </div>
            <div className="mt-4">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-zinc-500">
                High-Risk Vendors
              </div>
              <div className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
                <AnimatedNumber value={metrics.highRiskVendors} />
                <span className="text-sm text-zinc-500 font-normal">/{vendors.length}</span>
              </div>
              <div className="mt-1 font-mono text-[10px] text-zinc-400">
                Server-scored TPRM
              </div>
            </div>
          </SpotlightCard>

          <SpotlightCard
            glowColor="crimson"
            className="p-5 flex flex-col justify-between cursor-pointer"
            onClick={() => onNavigate('incidents')}
          >
            <div className="flex items-center justify-between">
              <Siren className="h-4.5 w-4.5 text-[#ef233c]" />
              <ArrowUpRight className="h-3.5 w-3.5 text-zinc-600" />
            </div>
            <div className="mt-4">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-zinc-500">
                Real Incidents
              </div>
              <div className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
                <AnimatedNumber value={metrics.activeIncidents} />
              </div>
              <div className="mt-1 font-mono text-[10px] text-zinc-400">
                {metrics.activeDrills} simulated drill(s)
              </div>
            </div>
          </SpotlightCard>
        </div>
      </div>

      {!notTested && (
      <SpotlightCard className="p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
              Saved assessment comparison
            </div>
            <p className="mt-1 text-[11px] text-zinc-400">
              Changes are calculated between saved assessments. This is not live monitoring.
            </p>
            {assessmentChanges.hasPreviousAssessment && (
              <p className="mt-1 text-[10px] text-zinc-500">
                Compared with the previous saved assessment.
              </p>
            )}
          </div>
          {canRunAssessment && (
            <button
              type="button"
              disabled={assessmentRunning}
              onClick={async () => {
                setAssessmentRunning(true);
                try {
                  await runAssessmentNow();
                } finally {
                  setAssessmentRunning(false);
                }
              }}
              className="shrink-0 rounded-lg bg-[#1d5c85] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {assessmentRunning ? 'Running assessment…' : 'Run assessment now'}
            </button>
          )}
        </div>

        {assessmentChanges.hasPreviousAssessment ? (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-lg border border-white/[0.08] bg-white/[0.025] p-3">
              <div className="text-[10px] uppercase text-zinc-500">Score change</div>
              <div className="mt-1 text-lg font-semibold text-white">
                {assessmentChanges.scoreChange === null
                  ? '—'
                  : `${assessmentChanges.scoreChange > 0 ? '+' : ''}${assessmentChanges.scoreChange} points`}
              </div>
              <div className="text-[10px] text-zinc-500">
                {assessmentChanges.previousScore}% → {assessmentChanges.currentScore}%
              </div>
            </div>
            <div className="rounded-lg border border-white/[0.08] bg-white/[0.025] p-3">
              <div className="text-[10px] uppercase text-zinc-500">Newly failed</div>
              {assessmentChanges.newlyFailed.length ? (
                assessmentChanges.newlyFailed.map((control) => (
                  <div key={control.id} className="mt-1 text-xs text-rose-300">
                    {control.title}
                  </div>
                ))
              ) : (
                <div className="mt-1 text-xs text-zinc-400">None</div>
              )}
            </div>
            <div className="rounded-lg border border-white/[0.08] bg-white/[0.025] p-3">
              <div className="text-[10px] uppercase text-zinc-500">Newly fixed</div>
              {assessmentChanges.newlyFixed.length ? (
                assessmentChanges.newlyFixed.map((control) => (
                  <div key={control.id} className="mt-1 text-xs text-emerald-300">
                    {control.title}
                  </div>
                ))
              ) : (
                <div className="mt-1 text-xs text-zinc-400">None</div>
              )}
            </div>
            <div className="rounded-lg border border-white/[0.08] bg-white/[0.025] p-3">
              <div className="text-[10px] uppercase text-zinc-500">New vendor risks</div>
              {assessmentChanges.newVendorRisks.length ? (
                assessmentChanges.newVendorRisks.map((risk) => (
                  <div key={risk.id} className="mt-1 text-xs text-amber-300">
                    {risk.name} · risk {risk.riskScore}
                  </div>
                ))
              ) : (
                <div className="mt-1 text-xs text-zinc-400">None</div>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-4 text-xs text-zinc-400">
            {assessmentChanges.currentScore === null
              ? 'No saved assessments are available yet.'
              : `Latest saved score: ${assessmentChanges.currentScore}%. Run another assessment to compare changes.`}
          </p>
        )}
      </SpotlightCard>
      )}

      {/* Charts Row */}
      {!notTested && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SpotlightCard glowColor="silver" className="lg:col-span-7 p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                Recorded Snapshots
              </div>
              <h2 className="font-display text-base font-semibold text-white mt-0.5">
                DPDP &amp; CERT-In Readiness Trajectory
              </h2>
            </div>
            <div className="flex items-center gap-4 font-mono text-[10px] text-zinc-400">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#ef233c]" /> DPDP
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#10b981]" /> CERT-In
              </span>
            </div>
          </div>
          {history.length === 0 ? (
            <div className="h-[240px] flex flex-col items-center justify-center rounded-xl border border-dashed border-white/10 text-center p-6">
              <div className="text-xs font-semibold text-zinc-300">No historical snapshots yet</div>
              <p className="mt-1 text-[11px] text-zinc-500 max-w-sm">
                PRAMAANIX does not fabricate historical trends. Real snapshots appear here automatically
                as you add assets, evaluate controls, or verify Claim vs Proof evidence.
              </p>
            </div>
          ) : (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={history} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dpdpGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef233c" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#ef233c" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="certGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis domain={[0, 100]} stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0b0b11',
                      border: '1px solid rgba(255,255,255,0.14)',
                      borderRadius: 10,
                      fontSize: 11,
                    }}
                  />
                  <Area type="monotone" dataKey="dpdp" name="DPDP Score" stroke="#ef233c" strokeWidth={2} fill="url(#dpdpGrad)" />
                  <Area type="monotone" dataKey="certIn" name="CERT-In Score" stroke="#10b981" strokeWidth={2} fill="url(#certGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </SpotlightCard>

        <SpotlightCard glowColor="crimson" className="lg:col-span-5 p-6">
          <div className="mb-5">
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
              Statutory Weighting
            </div>
            <h2 className="font-display text-base font-semibold text-white mt-0.5">
              Modeled Exposure by Head (₹ Cr)
            </h2>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={exposureData} layout="vertical" margin={{ top: 0, right: 16, left: 10, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.04)" horizontal={false} />
                <XAxis type="number" stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="name" stroke="#a1a1aa" fontSize={10.5} width={108} tickLine={false} axisLine={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                  contentStyle={{
                    backgroundColor: '#0b0b11',
                    border: '1px solid rgba(255,255,255,0.14)',
                    borderRadius: 10,
                    fontSize: 11,
                  }}
                />
                <Bar dataKey="cr" name="₹ Cr Exposure" radius={[0, 6, 6, 0]} barSize={20}>
                  {exposureData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SpotlightCard>
      </div>
      )}

      {/* Actionable Bottom Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SpotlightCard glowColor="emerald" className="lg:col-span-6 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#ef233c]">
                Priority Queue
              </div>
              <h2 className="font-display text-base font-semibold text-white mt-0.5">
                Recommended Corrective Actions
              </h2>
            </div>
            <button
              onClick={() => onNavigate('drift')}
              className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 hover:text-white cursor-pointer"
            >
              View All ({openDrifts.length}) →
            </button>
          </div>

          <div className="space-y-2.5">
            {topFixes.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6 text-center">
                <CheckCircle2 className="h-7 w-7 text-zinc-500 mx-auto mb-2" />
                <div className="text-sm font-semibold text-white">No Open Drift Alerts</div>
                <div className="text-xs text-zinc-400 mt-1">
                  Register assets or upload Claim vs Proof evidence to monitor compliance drift.
                </div>
              </div>
            ) : (
              topFixes.map((fix) => (
                <motion.div
                  layout
                  key={fix.id}
                  className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-white/20 transition"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <SeverityPill severity={fix.severity} />
                      {fix.isSimulated && (
                        <span className="rounded border border-[#f59e0b]/40 bg-[#f59e0b]/15 px-1.5 py-0.5 font-mono text-[9px] text-[#fbbf24]">
                          SIMULATED
                        </span>
                      )}
                      <span className="font-mono text-[10px] text-zinc-500">{fix.clause}</span>
                      <span className="font-mono text-[10px] text-[#ff6b7d]">₹{fix.penaltyExposureCr} Cr</span>
                    </div>
                    <div className="mt-1.5 text-xs font-semibold text-white truncate">{fix.title}</div>
                    <div className="mt-0.5 text-[11px] text-zinc-500 truncate">{fix.source}</div>
                  </div>
                  <button
                    onClick={() => remediateDrift(fix.id)}
                    className="btn-sweep shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#10b981]/40 bg-[#10b981]/12 px-3 py-2 text-[11px] font-semibold text-[#34d399] hover:bg-[#10b981]/25 transition active:scale-[0.97] cursor-pointer"
                  >
                    <Zap className="h-3 w-3" />
                    Log Fix
                  </button>
                </motion.div>
              ))
            )}
          </div>
        </SpotlightCard>

        <SpotlightCard glowColor="silver" className="lg:col-span-3 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                Asset Matrix
              </div>
              <h2 className="font-display text-base font-semibold text-white mt-0.5">Risk Heatmap</h2>
            </div>
            <Database className="h-4 w-4 text-zinc-500" />
          </div>
          <div className="space-y-2.5">
            <div className="grid grid-cols-4 gap-1.5 font-mono text-[9px] uppercase tracking-wider text-zinc-500 text-center">
              <div className="text-left">Tier</div>
              <div>Risk</div>
              <div>Part</div>
              <div>Safe</div>
            </div>
            {matrixCounts.map((row) => (
              <div key={row.sens} className="grid grid-cols-4 gap-1.5 items-center">
                <div className="text-[11px] font-medium text-zinc-300">{row.sens}</div>
                <button
                  onClick={() => onNavigate('inventory')}
                  className={clsx(
                    'h-12 rounded-lg font-mono text-sm font-bold border transition hover:scale-105 cursor-pointer',
                    row.exposed > 0 ? 'bg-[#ef233c]/25 border-[#ef233c]/45 text-[#ff8594]' : 'bg-white/[0.02] border-white/[0.06] text-zinc-600'
                  )}
                >
                  {row.exposed}
                </button>
                <button
                  onClick={() => onNavigate('inventory')}
                  className={clsx(
                    'h-12 rounded-lg font-mono text-sm font-bold border transition hover:scale-105 cursor-pointer',
                    row.partial > 0 ? 'bg-[#f59e0b]/20 border-[#f59e0b]/40 text-[#fbbf24]' : 'bg-white/[0.02] border-white/[0.06] text-zinc-600'
                  )}
                >
                  {row.partial}
                </button>
                <button
                  onClick={() => onNavigate('inventory')}
                  className={clsx(
                    'h-12 rounded-lg font-mono text-sm font-bold border transition hover:scale-105 cursor-pointer',
                    row.locked > 0 ? 'bg-[#10b981]/20 border-[#10b981]/40 text-[#34d399]' : 'bg-white/[0.02] border-white/[0.06] text-zinc-600'
                  )}
                >
                  {row.locked}
                </button>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[10.5px] text-zinc-500">
            Internal assessment metric — not legal certification.
          </p>
        </SpotlightCard>

        <SpotlightCard glowColor="amber" className="lg:col-span-3 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                Third-Party Watch
              </div>
              <h2 className="font-display text-base font-semibold text-white mt-0.5">Top Vendor Risk</h2>
            </div>
            <AlertTriangle className="h-4 w-4 text-[#f59e0b]" />
          </div>
          <div className="space-y-3">
            {riskyVendors.length === 0 ? (
              <div className="py-6 text-center text-xs text-zinc-500">No processors registered yet.</div>
            ) : (
              riskyVendors.map((v) => {
                const score = vendorRiskScore(v);
                return (
                  <button
                    key={v.id}
                    onClick={() => onNavigate('vendors')}
                    className="w-full text-left rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 hover:border-white/20 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white truncate">{v.name}</span>
                      <span
                        className={clsx(
                          'font-mono text-xs font-bold tabular-nums',
                          score >= 60 ? 'text-[#ff5c70]' : score >= 35 ? 'text-[#fbbf24]' : 'text-[#34d399]'
                        )}
                      >
                        {score}
                      </span>
                    </div>
                    <div className="mt-1 text-[10px] text-zinc-500 truncate">
                      {v.dpaSigned ? 'DPA Active' : 'NO DPA'} · SLA {v.breachSlaHours}h · {v.country}
                    </div>
                    <div className="mt-2 h-1 rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${score}%`,
                          backgroundColor: score >= 60 ? '#ef233c' : score >= 35 ? '#f59e0b' : '#10b981',
                        }}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </SpotlightCard>
      </div>
    </div>
  );
};
