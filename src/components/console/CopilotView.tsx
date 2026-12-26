import React, { useState } from 'react';
import { Send, Sparkles, ArrowRight, Terminal } from 'lucide-react';
import { useGovernance } from '../../store/GovernanceContext';
import type { ConsoleView } from '../../types/governance';
import { SpotlightCard } from '../ui/TacticalUI';
import clsx from 'clsx';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  title?: string;
  body: string;
  bullets?: string[];
  action?: { label: string; view: ConsoleView };
}

const PROMPTS = [
  'What is my highest ₹ penalty exposure right now?',
  'Show all CERT-In 2022 readiness gaps',
  'Which vendors lack signed DPAs or 6h SLAs?',
  'Generate a rapid remediation plan to reach DEFCON 4',
];

export const CopilotView: React.FC<{ onNavigate: (v: ConsoleView) => void }> = ({ onNavigate }) => {
  const { metrics, drifts, vendors, assets, consents, vendorRiskScore } = useGovernance();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'init',
      role: 'assistant',
      title: 'TRINEX Oracle // Live State Connected',
      body: `Monitoring ${assets.length} personal-data stores, ${vendors.length} third-party processors, and ${drifts.filter((d) => !d.resolved).length} open drift alerts. Current posture: ${metrics.overallScore}% (DEFCON ${metrics.defconLevel}) with ₹${metrics.penaltyExposureCr} Cr modeled exposure.`,
      bullets: [
        'Ask about statutory ₹ penalty ceilings, DPDP clauses, or CERT-In compliance.',
        'Query live vendor risk scores, dark patterns, or NTP/180-day log gaps.',
      ],
      action: { label: 'Open Executive Overview', view: 'overview' },
    },
  ]);

  const answerQuery = (q: string): ChatMsg => {
    const low = q.toLowerCase();
    const openDrifts = drifts.filter((d) => !d.resolved);

    if (low.includes('cert') || low.includes('ntp') || low.includes('log') || low.includes('6h')) {
      const certDrifts = openDrifts.filter((d) => d.framework === 'CERT-In 2022');
      const noLog = assets.filter((a) => !a.logsInIndia180d);
      const noNtp = assets.filter((a) => !a.ntpSynced);
      return {
        id: String(Date.now()),
        role: 'assistant',
        title: `CERT-In Readiness Score: ${metrics.certInScore}%`,
        body: `Found ${certDrifts.length} active CERT-In drift alert(s), ${noLog.length} asset(s) missing 180-day India log residency, and ${noNtp.length} asset(s) drifted from NIC/NPL NTP servers.`,
        bullets: [
          ...certDrifts.map((d) => `${d.id}: ${d.title} (${d.clause})`),
          ...noLog.slice(0, 3).map((a) => `Log gap on ${a.name} (${a.residency})`),
          ...noNtp.slice(0, 3).map((a) => `NTP skew on ${a.name}`),
        ],
        action: { label: 'Open CERT-In War Room', view: 'incidents' },
      };
    }

    if (low.includes('vendor') || low.includes('dpa') || low.includes('tprm') || low.includes('third')) {
      const missing = vendors.filter((v) => !v.dpaSigned);
      const slow = vendors.filter((v) => v.breachSlaHours > 6);
      return {
        id: String(Date.now()),
        role: 'assistant',
        title: `Vendor Risk Analysis (${metrics.highRiskVendors} High-Risk)`,
        body: `Under DPDP Section 8(2), fiduciaries remain liable for processor failures. ${missing.length} vendor(s) lack signed DPAs and ${slow.length} exceed the 6-hour CERT-In supporting SLA.`,
        bullets: vendors
          .slice()
          .sort((a, b) => vendorRiskScore(b) - vendorRiskScore(a))
          .slice(0, 4)
          .map(
            (v) =>
              `${v.name} — Risk ${vendorRiskScore(v)}/100 · DPA: ${v.dpaSigned ? 'Yes' : 'MISSING'} · SLA: ${v.breachSlaHours}h`
          ),
        action: { label: 'Open Vendor TPRM', view: 'vendors' },
      };
    }

    if (low.includes('exposure') || low.includes('penalty') || low.includes('crore') || low.includes('highest')) {
      const sorted = [...openDrifts].sort((a, b) => b.penaltyExposureCr - a.penaltyExposureCr);
      return {
        id: String(Date.now()),
        role: 'assistant',
        title: `Modeled Penalty Exposure: ₹${metrics.penaltyExposureCr} Cr`,
        body: sorted.length
          ? `Highest single threat is ${sorted[0].id} (${sorted[0].clause}) carrying up to ₹${sorted[0].penaltyExposureCr} Cr statutory ceiling.`
          : 'Zero open drift alerts! Residual risk comes strictly from baseline asset or vendor controls.',
        bullets: sorted
          .slice(0, 4)
          .map((d) => `${d.id} · ₹${d.penaltyExposureCr} Cr · ${d.title}`),
        action: { label: 'Remediate on Drift Radar', view: 'drift' },
      };
    }

    if (low.includes('plan') || low.includes('defcon') || low.includes('boost') || low.includes('remediat')) {
      const dark = consents.filter((c) => c.darkPatternFlag);
      return {
        id: String(Date.now()),
        role: 'assistant',
        title: `Rapid Hardening Roadmap (Current: ${metrics.overallScore}%)`,
        body: `Execute these 4 actions in order to maximize readiness score and collapse statutory exposure immediately:`,
        bullets: [
          openDrifts[0]
            ? `1. Neutralize ${openDrifts[0].id} (${openDrifts[0].title}) — saves ₹${openDrifts[0].penaltyExposureCr} Cr.`
            : '1. All drift alerts already neutralized!',
          dark[0]
            ? `2. Patch dark-pattern notice ${dark[0].id} (${dark[0].purpose}) under DPDP Sec 6(1).`
            : '2. All consent notices verified clean.',
          metrics.highRiskVendors > 0
            ? `3. Execute DPAs & 4h breach SLAs for ${metrics.highRiskVendors} high-risk vendor(s).`
            : '3. Vendor DPA portfolio fully hardened.',
          '4. Export updated PDF/JSON Readiness Dossier for DPO & board sign-off.',
        ],
        action: { label: 'Generate Readiness Report', view: 'reports' },
      };
    }

    return {
      id: String(Date.now()),
      role: 'assistant',
      title: `Live Governance Snapshot — ${metrics.overallScore}% Readiness`,
      body: `Across your environment: ${metrics.openDrifts} open drifts, ${metrics.unencryptedAssets} unencrypted stores, ${metrics.highRiskVendors} high-risk vendors, ${metrics.darkPatternsCount} dark patterns, and ${metrics.pendingDsrs} pending DSR tickets.`,
      bullets: [
        `DPDP Act 2023 Readiness: ${metrics.dpdpScore}%`,
        `CERT-In 2022 Readiness: ${metrics.certInScore}%`,
        `Total Modeled Exposure: ₹${metrics.penaltyExposureCr} Cr (DEFCON ${metrics.defconLevel})`,
      ],
      action: { label: 'Inspect Regulatory Matrix', view: 'matrix' },
    };
  };

  const handleSend = (text?: string) => {
    const q = (text ?? input).trim();
    if (!q) return;
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', body: q },
      answerQuery(q),
    ]);
    if (!text) setInput('');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Main Chat Panel */}
      <SpotlightCard interactive={false} className="xl:col-span-8 flex flex-col h-[600px]">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ef233c]/15 border border-[#ef233c]/40">
              <Sparkles className="h-4 w-4 text-[#ef233c]" />
            </div>
            <div>
              <div className="font-display text-sm font-semibold text-white">TRINEX Oracle</div>
              <div className="font-mono text-[9.5px] text-[#34d399]">
                ● LOCAL LIVE-TELEMETRY REASONING ENGINE
              </div>
            </div>
          </div>
          <Terminal className="h-4 w-4 text-zinc-500" />
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className={clsx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}
            >
              <div
                className={clsx(
                  'max-w-[88%] rounded-2xl border p-4 text-xs leading-relaxed',
                  m.role === 'user'
                    ? 'border-white/15 bg-white/[0.08] text-white'
                    : 'border-white/[0.09] bg-[#060609] text-zinc-200'
                )}
              >
                {m.title && (
                  <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#ff6b7d] font-semibold mb-1.5">
                    {m.title}
                  </div>
                )}
                <p>{m.body}</p>
                {m.bullets && (
                  <ul className="mt-2.5 space-y-1 font-mono text-[11px] text-zinc-400">
                    {m.bullets.map((b, i) => (
                      <li key={i}>› {b}</li>
                    ))}
                  </ul>
                )}
                {m.action && (
                  <button
                    onClick={() => onNavigate(m.action!.view)}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-white hover:border-[#ef233c]/50 transition cursor-pointer"
                  >
                    {m.action.label} <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="border-t border-white/[0.08] p-4 flex gap-2.5"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Oracle about your DPDP gaps, vendors, exposure, or CERT-In logs..."
            className="flex-1 rounded-xl border border-white/12 bg-[#040406] px-4 py-2.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#ef233c]/60"
          />
          <button
            type="submit"
            className="btn-sweep inline-flex items-center gap-2 rounded-xl bg-[#ef233c] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#ff2e47] transition cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            Ask
          </button>
        </form>
      </SpotlightCard>

      {/* Suggested Intelligence Queries */}
      <SpotlightCard glowColor="crimson" className="xl:col-span-4 p-6 h-fit">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#ef233c]">
          Quick Prompts
        </div>
        <h3 className="mt-1 font-display text-base font-semibold text-white">
          Run Instant Diagnostics
        </h3>
        <div className="mt-4 space-y-2.5">
          {PROMPTS.map((p) => (
            <button
              key={p}
              onClick={() => handleSend(p)}
              className="w-full text-left rounded-xl border border-white/[0.09] bg-white/[0.025] p-3.5 text-xs text-zinc-200 hover:border-[#ef233c]/45 hover:bg-[#ef233c]/[0.07] transition cursor-pointer"
            >
              “{p}”
            </button>
          ))}
        </div>
        <div className="mt-6 rounded-xl border border-white/[0.07] bg-black/40 p-3.5 font-mono text-[10px] text-zinc-500">
          Oracle reads live reactive state directly in-browser. Every drift you remediate or vendor
          DPA you sign immediately changes its answers.
        </div>
      </SpotlightCard>
    </div>
  );
};
