import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  ShieldAlert,
  Radar,
  Lock,
  Activity,
  FileText,
  Scale,
  Clock,
  Cpu,
  Database,
  Users,
  GitBranch,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  ChevronRight,
  Terminal,
  Zap,
  Globe2,
} from 'lucide-react';
import { useGovernance } from '../../store/GovernanceContext';
import type { ConsoleView } from '../../types/governance';
import {
  AnimatedNumber,
  DefconBadge,
  ReadinessDial,
  SpotlightCard,
  PramaanixLogo,
} from '../ui/TacticalUI';
import clsx from 'clsx';

interface LandingProps {
  onLaunchConsole: (view?: ConsoleView) => void;
}

const PILLARS = [
  {
    id: 'consent',
    index: '01',
    title: 'Consent & Rights Core',
    subtitle: 'Rule 3 notices, withdrawals & grievance SLAs',
    description:
      'Capture itemized, multilingual consent across digital and branch journeys. Automate erasure, access, and grievance cascades across downstream processors before statutory timers expire.',
    accent: 'emerald' as const,
    view: 'consent' as ConsoleView,
    modules: [
      {
        name: 'Multilingual Notice Engine',
        desc: 'Itemized English & Eighth Schedule language notices with dark-pattern auditing.',
        tag: 'DPDP Sec 5 & 6',
      },
      {
        name: 'DPRM & Erasure Orchestrator',
        desc: 'Track access, correction, erasure & nomination requests with live vendor cascades.',
        tag: 'Sec 11–14',
      },
      {
        name: 'Real-Time Withdrawal Ledger',
        desc: 'Revocation webhooks propagate immediately to CRMs, SMS gateways & ad SDKs.',
        tag: 'Immutable Log',
      },
    ],
  },
  {
    id: 'discovery',
    index: '02',
    title: 'Data Discovery & Lineage',
    subtitle: 'Find Indian PII, shadow lakes & unmapped flows',
    description:
      'Continuously classify structured databases, object buckets, SaaS tools, and staging lakes. Spot Aadhaar, PAN, UPI, and IFSC exposure with Verhoeff checksum validation and live lineage graphs.',
    accent: 'amber' as const,
    view: 'inventory' as ConsoleView,
    modules: [
      {
        name: 'India-Native PII Scanner',
        desc: 'Detects Aadhaar (Verhoeff-verified), PAN, UPI, IFSC, Passport & mobile numbers.',
        tag: 'PETs Masking',
      },
      {
        name: 'Live ROPA & Asset Inventory',
        desc: 'Links every store to residency, encryption, consent binding, and retention TTL.',
        tag: 'Sec 8(5) & 8(7)',
      },
      {
        name: 'Animated Data Flow Graph',
        desc: 'Visualize source-to-vendor pathways and flag unencrypted or cross-border egress.',
        tag: 'Zero Blindspots',
      },
    ],
  },
  {
    id: 'risk',
    index: '03',
    title: 'Continuous Risk & CERT-In Shield',
    subtitle: 'Drift radar, vendor TPRM & 6-hour war room',
    description:
      'Replace static spreadsheets with live configuration drift detection, third-party processor risk scoring, NIC/NPL NTP synchronization checks, 180-day India log verification, and audit-ready dossier exports.',
    accent: 'crimson' as const,
    view: 'drift' as ConsoleView,
    modules: [
      {
        name: 'Config & Process Drift Radar',
        desc: 'Flags disabled KMS keys, dropped log retention, NTP skew & dark-pattern releases.',
        tag: 'Auto-Remediate',
      },
      {
        name: 'Processor Accountability (TPRM)',
        desc: 'Scores external vendors on DPA coverage, 6h breach SLAs, ISO/SOC2 & residency.',
        tag: 'DPDP Sec 8(2)',
      },
      {
        name: '6-Hr CERT-In & 72-Hr DPBI Clock',
        desc: 'Synchronized dual breach countdowns with Annexure-I draft packets & PDF dossiers.',
        tag: 'Dir. 70B(6)',
      },
    ],
  },
];

const PENALTY_TIERS = [
  {
    amount: '₹250 Cr',
    clause: 'DPDP Sec 8(5)',
    label: 'Failure to maintain reasonable security safeguards',
    mapped: 'KMS Encryption, Drift Radar & Shadow PII Quarantine',
    view: 'drift' as ConsoleView,
    severity: 'critical' as const,
  },
  {
    amount: '₹200 Cr',
    clause: 'DPDP Sec 8(6)',
    label: 'Failure to notify DPBI & Data Principals of breach',
    mapped: '72-Hr DPB Breach War Room & Multilingual Alerts',
    view: 'incidents' as ConsoleView,
    severity: 'critical' as const,
  },
  {
    amount: '₹200 Cr',
    clause: 'DPDP Sec 9',
    label: 'Children’s data tracking or missing parental gate',
    mapped: 'Minor Cohort SDK Gate & VPC Verification',
    view: 'consent' as ConsoleView,
    severity: 'critical' as const,
  },
  {
    amount: '₹150 Cr',
    clause: 'DPDP Sec 10',
    label: 'Significant Data Fiduciary (DPO / DPIA / Audit) lapse',
    mapped: 'Regulatory Matrix & Readiness Dossier Export',
    view: 'reports' as ConsoleView,
    severity: 'high' as const,
  },
  {
    amount: '₹50 Cr',
    clause: 'DPDP Sec 5, 6, 11–14',
    label: 'Invalid consent, dark patterns, or rights SLA failure',
    mapped: 'Notice Engine, Dark-Pattern Detector & DSR Queue',
    view: 'consent' as ConsoleView,
    severity: 'high' as const,
  },
  {
    amount: '1 Yr / Fine',
    clause: 'CERT-In 70B(6)',
    label: 'Missed 6-hr reporting, 180-day logs, or NTP drift',
    mapped: 'NIC/NPL NTP Monitor & 180d India Log Vault',
    view: 'incidents' as ConsoleView,
    severity: 'crimson_alt' as const,
  },
];

const PIPELINE_STEPS = [
  { icon: Database, title: 'Ingest & Discover', desc: 'Databases, S3, SaaS, Branches & APIs', tag: '01' },
  { icon: Radar, title: 'Detect Drift', desc: 'PII leaks, NTP skew, ACL & UI changes', tag: '02' },
  { icon: Scale, title: 'Map Obligations', desc: 'DPDP 2023 & CERT-In 2022 controls', tag: '03' },
  { icon: Zap, title: 'Remediate Live', desc: 'One-click CLI playbooks & vendor gates', tag: '04' },
  { icon: FileText, title: 'Prove Readiness', desc: 'Board PDF, CSV & JSON audit bundles', tag: '05' },
];

export const LandingShowcase: React.FC<LandingProps> = ({ onLaunchConsole }) => {
  const { metrics } = useGovernance();
  const [activePillar, setActivePillar] = useState(0);
  const [selectedPenalty, setSelectedPenalty] = useState(0);
  const currentPillar = PILLARS[activePillar];

  return (
    <div className="min-h-screen bg-[#040406] text-[#f2f2f5] relative overflow-x-clip">
      {/* Global atmospheric obsidian layers */}
      <div className="fixed inset-0 doomsday-grid opacity-75 pointer-events-none" />
      <div className="fixed inset-0 scanline-overlay opacity-60 pointer-events-none" />
      <div className="fixed top-[-240px] left-1/2 -translate-x-1/2 w-[980px] h-[540px] rounded-full bg-[#ef233c]/[0.09] blur-[140px] pointer-events-none" />
      <div className="fixed bottom-[-180px] right-[-120px] w-[580px] h-[480px] rounded-full bg-zinc-500/[0.06] blur-[120px] pointer-events-none" />

      {/* Top Glass Navigation */}
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#040406]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
          <PramaanixLogo />
          <nav className="hidden md:flex items-center gap-7 text-xs font-medium tracking-wide text-zinc-400">
            <a href="#pillars" className="hover:text-white transition">Architecture</a>
            <a href="#exposure" className="hover:text-white transition">Penalty Matrix</a>
            <a href="#pipeline" className="hover:text-white transition">Workflow</a>
            <a href="#oracle" className="hover:text-white transition">Pramaanix Oracle</a>
          </nav>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex">
              <DefconBadge
                level={metrics.defconLevel}
                label={metrics.defconLabel}
                tone={metrics.defconTone}
                compact
              />
            </div>
            <button
              onClick={() => onLaunchConsole('overview')}
              className="btn-sweep inline-flex items-center gap-2 rounded-lg bg-[#ef233c] px-4 py-2 text-xs font-semibold tracking-wide text-white shadow-[0_0_25px_rgba(239,35,60,0.35)] transition hover:bg-[#ff2f48] active:scale-[0.98] cursor-pointer"
            >
              Launch Console
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Live Doomsday Status Ticker */}
      <div className="relative z-20 border-b border-white/[0.06] bg-[#08080c]/90 overflow-hidden py-2">
        <div className="flex w-max animate-marquee items-center gap-8 font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400">
          {[0, 1].map((dup) => (
            <div key={dup} className="flex items-center gap-8 pr-8">
              <span className="flex items-center gap-2 text-[#ff6b7d]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#ef233c]" />
                TRK-05 // DPDP PRIVACY GOVERNANCE &amp; REGULATORY RISK READINESS
              </span>
              <span>
                ACTIVE READINESS:{' '}
                <strong className="text-white">
                  {metrics.overallScore === null ? 'UNASSESSED' : `${metrics.overallScore}%`}
                </strong>
              </span>
              <span>
                OPEN DRIFTS: <strong className="text-[#fbbf24]">{metrics.openDrifts}</strong>
              </span>
              <span>
                MODELED EXPOSURE:{' '}
                <strong className="text-[#ff6b7d]">₹{metrics.penaltyExposureCr} CR</strong>
              </span>
              <span>
                CERT-IN WINDOW: <strong className="text-white">6H REPORTING MANDATE</strong>
              </span>
              <span>
                LOG RETENTION: <strong className="text-[#34d399]">180D INDIA RESIDENCY</strong>
              </span>
              <span>
                NTP STRATUM: <strong className="text-white">SAMAY1.NIC.IN / NPL</strong>
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* HERO */}
      <section className="relative z-10 mx-auto max-w-7xl px-5 sm:px-8 pt-14 pb-20 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Narrative */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7"
          >
            <div className="inline-flex items-center gap-2.5 rounded-full border border-white/12 bg-white/[0.03] px-3.5 py-1.5 mb-6">
              <span className="h-1.5 w-1.5 rounded-full bg-[#ef233c] shadow-[0_0_8px_#ef233c]" />
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-300">
                Enterprise Command · DPDP Act 2023 + CERT-In 2022
              </span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[62px] font-bold leading-[1.03] tracking-[-0.03em] text-white">
              Defend Personal Data
              <br />
              Before{' '}
              <span className="relative inline-block text-[#ef233c] text-glow-crimson">
                Zero Hour.
                <motion.span
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ delay: 0.55, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute left-0 right-0 -bottom-1 h-[2px] origin-left bg-gradient-to-r from-[#ef233c] via-[#ff6b7d] to-transparent"
                />
              </span>
            </h1>

            <p className="mt-6 max-w-2xl text-base sm:text-[17px] leading-relaxed text-zinc-400">
              An uncompromising privacy governance and regulatory risk-readiness platform built
              for Indian enterprises and public institutions. Continuously map personal-data
              inventories, govern vendor risk, intercept configuration drift, and execute 6-hour
              CERT-In &amp; DPDP detailed breach follow-up readiness from one black-ops command surface.
            </p>

            {/* Primary CTAs */}
            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                onClick={() => onLaunchConsole('overview')}
                className="btn-sweep group inline-flex items-center gap-2.5 rounded-xl bg-white px-6 py-3.5 text-sm font-semibold text-[#060609] transition hover:bg-zinc-200 active:scale-[0.98] cursor-pointer shadow-[0_12px_40px_-10px_rgba(255,255,255,0.28)]"
              >
                Enter Command Console
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>
              <button
                onClick={() => onLaunchConsole('inventory')}
                className="inline-flex items-center gap-2.5 rounded-xl border border-white/15 bg-white/[0.03] px-5 py-3.5 text-sm font-medium text-white backdrop-blur transition hover:border-[#ef233c]/50 hover:bg-[#ef233c]/[0.08] active:scale-[0.98] cursor-pointer"
              >
                <Radar className="h-4 w-4 text-[#ef233c]" />
                Run Live Indian PII Scan
              </button>
              <button
                onClick={() => onLaunchConsole('reports')}
                className="inline-flex items-center gap-2 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-400 hover:text-white transition cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5" />
                Audit Dossier
              </button>
            </div>

            {/* Key KPI Strip */}
            <div className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-white/10 pt-7">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
                  Max DPDP Ceiling
                </div>
                <div className="mt-1 font-display text-2xl font-bold text-white">₹250 Cr</div>
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
                  CERT-In Window
                </div>
                <div className="mt-1 font-display text-2xl font-bold text-[#ff6b7d]">6 Hours</div>
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
                  India Log Vault
                </div>
                <div className="mt-1 font-display text-2xl font-bold text-white">180 Days</div>
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
                  Live Modules
                </div>
                <div className="mt-1 font-display text-2xl font-bold text-[#34d399]">10 Linked</div>
              </div>
            </div>
          </motion.div>

          {/* Right Live Interactive Threat Console Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5"
          >
            <SpotlightCard glowColor="crimson" className="p-6 relative">
              {/* Animated vertical scan beam */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#ef233c]/12 to-transparent animate-scan-beam" />

              {/* Decorative corner radar */}
              <div className="flex items-center justify-between mb-5">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-400">
                    Live Posture Telemetry
                  </div>
                  <div className="font-display text-sm font-semibold text-white mt-0.5">
                    {metrics.hasData ? 'Authenticated Workspace' : 'Awaiting Workspace Sign-In'}
                  </div>
                </div>
                <DefconBadge
                  level={metrics.defconLevel}
                  label={metrics.defconLabel}
                  tone={metrics.defconTone}
                  compact
                />
              </div>

              {/* Center Dial + Dual Sub-Metrics */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-6 py-2">
                <div className="relative">
                  {/* Subtle radar ring behind dial */}
                  <div className="pointer-events-none absolute -inset-3 rounded-full border border-dashed border-white/[0.08] animate-radar" />
                  <ReadinessDial
                    score={metrics.overallScore}
                    size={168}
                    stroke={11}
                    label="Readiness"
                    sublabel={metrics.defconLevel ? `DEFCON ${metrics.defconLevel}` : 'NOT ASSESSED'}
                  />
                </div>
                <div className="flex-1 w-full space-y-3">
                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                      <span>DPDP Act 2023</span>
                      <span className="text-white font-semibold">
                        {metrics.dpdpScore === null ? '—' : `${metrics.dpdpScore}%`}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-[#ef233c] to-[#f59e0b]"
                        initial={{ width: 0 }}
                        animate={{ width: `${metrics.dpdpScore ?? 0}%` }}
                        transition={{ duration: 0.7 }}
                      />
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                      <span>CERT-In 2022</span>
                      <span className="text-white font-semibold">
                        {metrics.certInScore === null ? '—' : `${metrics.certInScore}%`}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-[#10b981] to-[#34d399]"
                        initial={{ width: 0 }}
                        animate={{ width: `${metrics.certInScore ?? 0}%` }}
                        transition={{ duration: 0.7 }}
                      />
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#ef233c]/30 bg-[#ef233c]/[0.07] p-3 flex items-center justify-between">
                    <div>
                      <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-[#ff7d8d]">
                        Modeled Exposure
                      </div>
                      <div className="font-mono text-lg font-bold text-white tabular-nums">
                        ₹<AnimatedNumber value={metrics.penaltyExposureCr} /> Cr
                      </div>
                    </div>
                    <AlertTriangle className="h-5 w-5 text-[#ef233c]" />
                  </div>
                </div>
              </div>

              {/* Interactive Live Test Bar inside Hero Card */}
              <div className="mt-5 border-t border-white/[0.08] pt-4">
                <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-3">
                  <span className="font-mono uppercase tracking-wider text-[10px]">
                    Interactive Simulation
                  </span>
                  <span className="font-mono text-[10px] text-zinc-500">
                    {metrics.openDrifts} open drift alerts
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={() => onLaunchConsole('drift')}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-[#ef233c]/35 bg-[#ef233c]/10 px-3 py-2 text-[11px] font-semibold text-[#ff7d8d] transition hover:bg-[#ef233c]/20 active:scale-[0.98] cursor-pointer"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Drift Radar
                  </button>
                  <button
                    onClick={() => onLaunchConsole('matrix')}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-[#10b981]/35 bg-[#10b981]/10 px-3 py-2 text-[11px] font-semibold text-[#34d399] transition hover:bg-[#10b981]/20 active:scale-[0.98] cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Claim vs Proof
                  </button>
                </div>
              </div>
            </SpotlightCard>
          </motion.div>
        </div>
      </section>

      {/* THREE PILLARS — INTERACTIVE ARCHITECTURE (Original narrative inspired by full-stack DPDP design) */}
      <section id="pillars" className="relative z-10 border-t border-white/[0.07] py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.6 }}
            className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-10"
          >
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ef233c]">
                // Unified Architecture
              </div>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                Three Interconnected Defense Pillars.
              </h2>
            </div>
            <p className="max-w-md text-sm text-zinc-400">
              Every module shares a single live telemetry graph. Fixing a drift, signing a vendor
              DPA, or masking a data lake updates your compliance score and readiness dossier in real
              time.
            </p>
          </motion.div>

          {/* Animated Pillar Tabs */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-8">
            {PILLARS.map((pillar, idx) => {
              const isSelected = activePillar === idx;
              return (
                <button
                  key={pillar.id}
                  onClick={() => setActivePillar(idx)}
                  className={clsx(
                    'relative text-left rounded-2xl p-5 border transition-all cursor-pointer overflow-hidden',
                    isSelected
                      ? 'border-white/20 bg-white/[0.05]'
                      : 'border-white/[0.07] bg-white/[0.015] hover:border-white/15 hover:bg-white/[0.03]'
                  )}
                >
                  {isSelected && (
                    <motion.div
                      layoutId="pillarActiveBorder"
                      className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#ef233c] via-white to-[#ef233c]"
                      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                    />
                  )}
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.2em]">
                    <span className={isSelected ? 'text-[#ef233c]' : 'text-zinc-500'}>
                      Pillar {pillar.index}
                    </span>
                    <ChevronRight
                      className={clsx(
                        'h-4 w-4 transition-transform',
                        isSelected ? 'text-white translate-x-0.5' : 'text-zinc-600'
                      )}
                    />
                  </div>
                  <div className="mt-2 font-display text-lg font-semibold text-white">
                    {pillar.title}
                  </div>
                  <div className="mt-1 text-xs text-zinc-400">{pillar.subtitle}</div>
                </button>
              );
            })}
          </div>

          {/* Active Pillar Content */}
          <AnimatePresence mode="wait">
            <motion.div
              key={currentPillar.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-5"
            >
              <SpotlightCard
                glowColor={currentPillar.accent}
                className="lg:col-span-5 p-7 flex flex-col justify-between"
              >
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-400">
                    System Pillar {currentPillar.index}
                  </div>
                  <h3 className="mt-3 font-display text-2xl sm:text-3xl font-bold text-white">
                    {currentPillar.title}
                  </h3>
                  <p className="mt-4 text-sm leading-relaxed text-zinc-400">
                    {currentPillar.description}
                  </p>
                </div>
                <button
                  onClick={() => onLaunchConsole(currentPillar.view)}
                  className="mt-8 inline-flex w-fit items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-5 py-2.5 text-xs font-semibold text-white transition hover:border-white/35 hover:bg-white/10 cursor-pointer"
                >
                  Open {currentPillar.title.split(' ')[0]} Module
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </SpotlightCard>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
                {currentPillar.modules.map((mod, i) => (
                  <motion.div
                    key={mod.name}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.08 }}
                    onClick={() => onLaunchConsole(currentPillar.view)}
                    className="h-full"
                  >
                    <SpotlightCard
                      glowColor={currentPillar.accent}
                      className="h-full p-5 flex flex-col justify-between cursor-pointer group"
                    >
                      <div>
                        <span className="inline-block rounded border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-zinc-300">
                          {mod.tag}
                        </span>
                        <h4 className="mt-4 font-display text-base font-semibold text-white group-hover:text-[#ff6b7d] transition-colors">
                          {mod.name}
                        </h4>
                        <p className="mt-2 text-xs leading-relaxed text-zinc-400">{mod.desc}</p>
                      </div>
                      <div className="mt-5 flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500 group-hover:text-white transition-colors">
                        Explore <ChevronRight className="h-3 w-3" />
                      </div>
                    </SpotlightCard>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* ANIMATED DATA-TO-READINESS PIPELINE */}
      <section id="pipeline" className="relative z-10 border-t border-white/[0.07] bg-[#060609]/80 py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ef233c]">
              // Continuous Readiness Loop
            </div>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-white">
              From Raw Systems to Audit-Proof Evidence
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 relative">
            {PIPELINE_STEPS.map((step, i) => {
              const Icon = step.icon;
              return (
                <motion.div
                  key={step.tag}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ delay: i * 0.08, duration: 0.5 }}
                >
                  <SpotlightCard glowColor={i === 3 ? 'emerald' : 'silver'} className="p-5 h-full">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-white">
                        <Icon className="h-4.5 w-4.5" />
                      </div>
                      <span className="font-mono text-xs text-zinc-600">{step.tag}</span>
                    </div>
                    <h3 className="font-display text-sm font-semibold text-white">{step.title}</h3>
                    <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">{step.desc}</p>
                  </SpotlightCard>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* INTERACTIVE STATUTORY PENALTY MATRIX */}
      <section id="exposure" className="relative z-10 border-t border-white/[0.07] py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5">
              <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ef233c]">
                // Doomsday Penalty Exposure
              </div>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-white leading-tight">
                One Blind Spot.
                <br />
                ₹250 Crore Liability.
              </h2>
              <p className="mt-4 text-sm text-zinc-400 leading-relaxed">
                India’s DPDP Act Schedule empowers penalties up to ₹250 Cr per breach—plus platform
                blocking under Section 37 for repeat offenses. CERT-In mandates 6-hour incident
                intimation with criminal liability under IT Act Section 70B(7).
              </p>

              {/* Selected Penalty Breakdown Card */}
              <SpotlightCard glowColor="crimson" active className="mt-7 p-6">
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#ff6b7d]">
                  {PENALTY_TIERS[selectedPenalty].clause}
                </div>
                <div className="mt-1 font-display text-3xl font-bold text-white">
                  {PENALTY_TIERS[selectedPenalty].amount}
                </div>
                <p className="mt-2 text-xs text-zinc-300">
                  {PENALTY_TIERS[selectedPenalty].label}
                </p>
                <div className="mt-4 rounded-lg border border-white/10 bg-black/50 p-3">
                  <div className="font-mono text-[9px] uppercase tracking-[0.18em] text-zinc-500">
                    PRAMAANIX Control Mapping
                  </div>
                  <div className="mt-1 text-xs text-[#34d399] font-medium">
                    {PENALTY_TIERS[selectedPenalty].mapped}
                  </div>
                </div>
                <button
                  onClick={() => onLaunchConsole(PENALTY_TIERS[selectedPenalty].view)}
                  className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-white hover:text-[#ff6b7d] transition cursor-pointer"
                >
                  Inspect Mapped Controls
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </SpotlightCard>
            </div>

            <div className="lg:col-span-7 space-y-2.5">
              {PENALTY_TIERS.map((tier, idx) => {
                const active = selectedPenalty === idx;
                return (
                  <motion.button
                    key={tier.clause}
                    onClick={() => setSelectedPenalty(idx)}
                    whileHover={{ x: 4 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                    className={clsx(
                      'w-full text-left rounded-xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition cursor-pointer',
                      active
                        ? 'border-[#ef233c]/50 bg-[#ef233c]/[0.08]'
                        : 'border-white/[0.08] bg-[#0b0b10] hover:border-white/20'
                    )}
                  >
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                          {tier.clause}
                        </span>
                        <span className="h-1 w-1 rounded-full bg-zinc-600" />
                        <span className="text-xs font-medium text-white">{tier.label}</span>
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-zinc-500">
                        Mitigated by: {tier.mapped}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={clsx(
                          'font-display text-lg font-bold tabular-nums',
                          active ? 'text-[#ff5c70]' : 'text-white'
                        )}
                      >
                        {tier.amount}
                      </span>
                      <ChevronRight
                        className={clsx('h-4 w-4', active ? 'text-[#ef233c]' : 'text-zinc-600')}
                      />
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* PRAMAANIX ORACLE + MODULE QUICK LAUNCH GRID */}
      <section id="oracle" className="relative z-10 border-t border-white/[0.07] bg-[#060609]/80 py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <SpotlightCard glowColor="crimson" className="p-8 sm:p-10 mb-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#ef233c]/35 bg-[#ef233c]/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-[#ff6b7d]">
                  <Sparkles className="h-3 w-3" />
                  Intelligent Governance Layer
                </div>
                <h2 className="mt-4 font-display text-3xl sm:text-4xl font-bold text-white">
                  Meet Pramaanix Oracle — Live AI Compliance Co-Pilot
                </h2>
                <p className="mt-3 text-sm text-zinc-400 leading-relaxed max-w-2xl">
                  Query your real-time inventory, vendor contracts, open configuration drifts, and
                  CERT-In readiness posture in plain English. Get prioritized remediation steps,
                  penalty reduction forecasts, and instant links into affected systems.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    onClick={() => onLaunchConsole('copilot')}
                    className="btn-sweep inline-flex items-center gap-2 rounded-xl bg-[#ef233c] px-5 py-3 text-xs font-semibold text-white hover:bg-[#ff2e47] transition cursor-pointer"
                  >
                    <Terminal className="h-4 w-4" />
                    Ask Pramaanix Oracle
                  </button>
                  <button
                    onClick={() => onLaunchConsole('lineage')}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-5 py-3 text-xs font-medium text-white hover:border-white/30 transition cursor-pointer"
                  >
                    <GitBranch className="h-4 w-4 text-[#10b981]" />
                    Inspect Data Lineage Graph
                  </button>
                </div>
              </div>
              <div className="lg:col-span-5">
                <div className="rounded-xl border border-white/10 bg-[#040406] p-4 font-mono text-[11px] space-y-3">
                  <div className="flex items-center justify-between border-b border-white/[0.07] pb-2 text-[10px] text-zinc-500">
                    <span>ORACLE // LIVE REASONING</span>
                    <span className="text-[#34d399]">● CONNECTED</span>
                  </div>
                  <div className="text-zinc-400">
                    &gt; <span className="text-white">Show top exposure &amp; fastest score boost</span>
                  </div>
                  <div className="rounded-lg border border-white/[0.08] bg-white/[0.03] p-3 text-zinc-300 space-y-1.5">
                    <div className="text-[#34d399] font-semibold">
                      Live DB-Backed Telemetry Query
                    </div>
                    <div className="text-[10.5px] text-zinc-400">
                      Sign in to query your real asset inventory, vendor DPAs, Claim vs Proof
                      contradictions, and CERT-In readiness posture.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </SpotlightCard>

          {/* Compact Jump Matrix to all 10 live console views */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {[
              { view: 'overview' as ConsoleView, icon: Activity, label: 'War Room' },
              { view: 'inventory' as ConsoleView, icon: Database, label: 'PII Inventory' },
              { view: 'lineage' as ConsoleView, icon: GitBranch, label: 'Flow Graph' },
              { view: 'consent' as ConsoleView, icon: Users, label: 'Consent & DSR' },
              { view: 'vendors' as ConsoleView, icon: Globe2, label: 'Vendor TPRM' },
              { view: 'drift' as ConsoleView, icon: Radar, label: 'Drift Radar' },
              { view: 'incidents' as ConsoleView, icon: Clock, label: 'CERT-In 6H' },
              { view: 'matrix' as ConsoleView, icon: Scale, label: 'Rule Matrix' },
              { view: 'copilot' as ConsoleView, icon: Cpu, label: 'AI Co-Pilot' },
              { view: 'reports' as ConsoleView, icon: Lock, label: 'Audit Report' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.view}
                  onClick={() => onLaunchConsole(item.view)}
                  className="group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#0a0a0f] px-4 py-3.5 text-left transition hover:border-[#ef233c]/45 hover:bg-white/[0.04] cursor-pointer"
                >
                  <Icon className="h-4 w-4 text-zinc-400 group-hover:text-[#ef233c] transition-colors shrink-0" />
                  <span className="text-xs font-medium text-zinc-200 group-hover:text-white truncate">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/[0.07] py-10">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <PramaanixLogo />
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500 text-center sm:text-right">
            TRK-05 · DPDP &amp; CERT-In Governance Platform · FastAPI + PostgreSQL / Supabase Backend
          </div>
        </div>
      </footer>
    </div>
  );
};
