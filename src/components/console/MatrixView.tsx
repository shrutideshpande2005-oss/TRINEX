import React, { useCallback, useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Search } from 'lucide-react';
import { REGULATORY_CONTROLS } from '../../data/initialData';
import { useGovernance } from '../../store/GovernanceContext';
import type { ComplianceStatus, Framework, RegulatoryControl } from '../../types/governance';
import { SlideDrawer, SpotlightCard } from '../ui/TacticalUI';
import clsx from 'clsx';

export const MatrixView: React.FC = () => {
  const { assets, vendors, consents, drifts, dsrs, incidents, vendorRiskScore } = useGovernance();
  const [frameworkFilter, setFrameworkFilter] = useState<'ALL' | Framework>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ComplianceStatus>('ALL');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<RegulatoryControl | null>(null);

  const evaluateStatus = useCallback((ctrl: RegulatoryControl): { status: ComplianceStatus; reason: string } => {
    const openDrifts = drifts.filter((d) => !d.resolved);
    switch (ctrl.id) {
      case 'DPDP-S5':
        return consents.some((c) => !c.itemized)
          ? { status: 'partial', reason: `${consents.filter((c) => !c.itemized).length} notice(s) lack full itemization.` }
          : { status: 'compliant', reason: 'All active notices are itemized and Rule 3 verified.' };
      case 'DPDP-S6': {
        const dp = consents.filter((c) => c.darkPatternFlag).length;
        const d6 = openDrifts.filter((d) => d.clause.includes('6(')).length;
        if (dp > 0 || d6 > 0) return { status: 'gap', reason: `${dp} dark-pattern notice(s) and ${d6} consent drift(s) open.` };
        return { status: 'compliant', reason: 'Zero dark patterns; affirmative consent verified.' };
      }
      case 'DPDP-S8-2': {
        const missing = vendors.filter((v) => !v.dpaSigned && !v.offboardingFlagged).length;
        const risky = vendors.filter((v) => vendorRiskScore(v) >= 60 && !v.offboardingFlagged).length;
        if (missing > 0) return { status: 'gap', reason: `${missing} active processor(s) missing signed DPAs.` };
        if (risky > 0) return { status: 'partial', reason: `${risky} vendor(s) carry elevated residual risk.` };
        return { status: 'compliant', reason: 'All processors governed under signed DPAs.' };
      }
      case 'DPDP-S8-5': {
        const unenc = assets.filter((a) => !a.encrypted).length;
        const d85 = openDrifts.filter((d) => d.clause.includes('8(5)')).length;
        if (unenc > 0 || d85 > 0) return { status: 'gap', reason: `${unenc} unencrypted asset(s) & ${d85} open security drift(s).` };
        return { status: 'compliant', reason: 'All inventories encrypted and drift-free.' };
      }
      case 'DPDP-S8-6':
        return incidents.some((i) => i.status === 'active')
          ? { status: 'partial', reason: 'Active incident requires DPBI 72-hour notification completion.' }
          : { status: 'compliant', reason: '72-hour breach workflow & templates ready.' };
      case 'DPDP-S8-7':
        return assets.some((a) => a.retentionDays > a.requiredRetentionDays * 2)
          ? { status: 'partial', reason: 'Over-retained datasets exceed ROPA TTL policy.' }
          : { status: 'compliant', reason: 'Purpose-bound retention schedules aligned.' };
      case 'DPDP-S9':
        return openDrifts.some((d) => d.clause.includes('9('))
          ? { status: 'gap', reason: 'Behavioral tracking on minor cohort missing parental gate.' }
          : { status: 'compliant', reason: 'Children’s cohort properly gated with VPC.' };
      case 'DPDP-S10':
        return openDrifts.some((d) => d.clause.includes('10'))
          ? { status: 'gap', reason: 'Shadow data lake lacks ROPA & DPIA coverage.' }
          : { status: 'compliant', reason: 'SDF controls, DPO & DPIA register current.' };
      case 'DPDP-S11':
        return dsrs.filter((r) => r.status !== 'resolved').length > 2
          ? { status: 'partial', reason: `${dsrs.filter((r) => r.status !== 'resolved').length} pending DSR/grievance tickets active.` }
          : { status: 'compliant', reason: 'DSR queue operating within SLA.' };
      case 'CERT-6H':
        return incidents.some((i) => i.status === 'active')
          ? { status: 'partial', reason: 'Active incident awaiting Annexure-I submission within 6h.' }
          : { status: 'compliant', reason: '6-hour escalation playbook verified & standing by.' };
      case 'CERT-NTP': {
        const skew = assets.filter((a) => !a.ntpSynced).length;
        const dNtp = openDrifts.some((d) => d.clause.includes('ii'));
        if (skew > 0 || dNtp) return { status: 'gap', reason: `${skew} asset(s) off NIC/NPL NTP stratum sync.` };
        return { status: 'compliant', reason: 'All clusters synchronized to NIC/NPL NTP.' };
      }
      case 'CERT-180D': {
        const gap = assets.filter((a) => !a.logsInIndia180d).length;
        const dLog = openDrifts.some((d) => d.clause.includes('iv'));
        if (gap > 0 || dLog) return { status: 'gap', reason: `${gap} asset(s) lack 180-day India log residency.` };
        return { status: 'compliant', reason: 'Immutable 180-day India logs verified.' };
      }
      default:
        return { status: 'compliant', reason: 'Control verified in current baseline.' };
    }
  }, [assets, vendors, consents, drifts, dsrs, incidents, vendorRiskScore]);

  const rows = useMemo(
    () =>
      REGULATORY_CONTROLS.map((c) => ({ ctrl: c, evalRes: evaluateStatus(c) })).filter(({ ctrl, evalRes }) => {
        const matchF = frameworkFilter === 'ALL' || ctrl.framework === frameworkFilter;
        const matchS = statusFilter === 'ALL' || evalRes.status === statusFilter;
        const matchQ =
          ctrl.title.toLowerCase().includes(query.toLowerCase()) ||
          ctrl.clause.toLowerCase().includes(query.toLowerCase()) ||
          ctrl.requirement.toLowerCase().includes(query.toLowerCase());
        return matchF && matchS && matchQ;
      }),
    [frameworkFilter, statusFilter, query, evaluateStatus]
  );

  return (
    <div className="space-y-6">
      {/* Controls & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search clause (e.g., Sec 8(5), 180-day, NTP)..."
            className="w-full rounded-xl border border-white/10 bg-[#0b0b11] pl-10 pr-4 py-2.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#ef233c]/50"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {(['ALL', 'DPDP 2023', 'CERT-In 2022'] as const).map((fw) => (
            <button
              key={fw}
              onClick={() => setFrameworkFilter(fw)}
              className={clsx(
                'rounded-lg border px-3 py-2 font-mono text-[10px] uppercase tracking-wider cursor-pointer transition',
                frameworkFilter === fw
                  ? 'border-white/30 bg-white text-[#060609] font-bold'
                  : 'border-white/10 bg-[#0b0b11] text-zinc-400 hover:text-white'
              )}
            >
              {fw}
            </button>
          ))}
          {(['ALL', 'gap', 'partial', 'compliant'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={clsx(
                'rounded-lg border px-3 py-2 font-mono text-[10px] uppercase tracking-wider cursor-pointer transition',
                statusFilter === st
                  ? 'border-[#ef233c]/50 bg-[#ef233c]/15 text-white'
                  : 'border-white/10 bg-[#0b0b11] text-zinc-400 hover:text-white'
              )}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Matrix Table */}
      <SpotlightCard interactive={false} className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 bg-white/[0.015]">
                <th className="px-5 py-3.5">Framework / Clause</th>
                <th className="px-4 py-3.5">Obligation Title</th>
                <th className="px-4 py-3.5">Live Finding</th>
                <th className="px-4 py-3.5">Penalty Ceiling</th>
                <th className="px-5 py-3.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-xs">
              {rows.map(({ ctrl, evalRes }) => (
                <tr
                  key={ctrl.id}
                  onClick={() => setSelected(ctrl)}
                  className="hover:bg-white/[0.03] transition cursor-pointer"
                >
                  <td className="px-5 py-4 whitespace-nowrap">
                    <div className="font-mono text-[10px] text-[#ef233c]">{ctrl.framework}</div>
                    <div className="font-mono text-xs font-semibold text-white">{ctrl.clause}</div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="font-semibold text-white">{ctrl.title}</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5">{ctrl.category}</div>
                  </td>
                  <td className="px-4 py-4 text-[11px] text-zinc-300 max-w-sm">{evalRes.reason}</td>
                  <td className="px-4 py-4 font-mono text-[11px] text-zinc-200 whitespace-nowrap">
                    {ctrl.maxPenaltyLabel}
                  </td>
                  <td className="px-5 py-4 text-right whitespace-nowrap">
                    {evalRes.status === 'compliant' ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#10b981]/35 bg-[#10b981]/15 px-2.5 py-1 font-mono text-[10px] font-bold text-[#34d399]">
                        <CheckCircle2 className="h-3 w-3" /> COMPLIANT
                      </span>
                    ) : evalRes.status === 'partial' ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#f59e0b]/40 bg-[#f59e0b]/15 px-2.5 py-1 font-mono text-[10px] font-bold text-[#fbbf24]">
                        <AlertTriangle className="h-3 w-3" /> PARTIAL
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#ef233c]/40 bg-[#ef233c]/15 px-2.5 py-1 font-mono text-[10px] font-bold text-[#ff6b7d]">
                        <XCircle className="h-3 w-3" /> GAP
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SpotlightCard>

      <SlideDrawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title || ''}
        subtitle={selected ? `${selected.framework} · ${selected.clause} · Penalty: ${selected.maxPenaltyLabel}` : ''}
      >
        {selected && (
          <div className="space-y-5">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Statutory Requirement
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-200">{selected.requirement}</p>
            </div>
            <div className="rounded-xl border border-[#10b981]/30 bg-[#10b981]/[0.07] p-4">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#34d399]">
                Recommended Corrective Playbook
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-200">{selected.remediationGuide}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/40 p-4 font-mono text-[11px] text-zinc-300">
              Live Evaluation: {evaluateStatus(selected).reason}
            </div>
          </div>
        )}
      </SlideDrawer>
    </div>
  );
};
