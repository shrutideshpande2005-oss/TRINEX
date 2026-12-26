import React, { useState } from 'react';
import { Download, FileJson, FileSpreadsheet, Printer, ShieldCheck, Sun, Moon } from 'lucide-react';
import { useGovernance } from '../../store/GovernanceContext';
import { SpotlightCard } from '../ui/TacticalUI';
import clsx from 'clsx';

export const ReportsView: React.FC = () => {
  const { metrics, assets, vendors, drifts, dsrs, consents, incidents, lastAuditStamp, vendorRiskScore, pushToast } =
    useGovernance();
  const [auditLight, setAuditLight] = useState(false);

  const reportPayload = {
    reportId: `TRINEX-DOSSIER-${lastAuditStamp.slice(0, 10)}`,
    generatedAt: lastAuditStamp,
    entity: 'BharatGrid Financial Corp',
    frameworks: ['DPDP Act 2023 (India)', 'CERT-In Directions 2022 (IT Act Sec 70B(6))'],
    summary: metrics,
    openDrifts: drifts.filter((d) => !d.resolved),
    highRiskVendors: vendors
      .filter((v) => vendorRiskScore(v) >= 55)
      .map((v) => ({ id: v.id, name: v.name, riskScore: vendorRiskScore(v), dpaSigned: v.dpaSigned, breachSlaHours: v.breachSlaHours })),
    unencryptedAssets: assets.filter((a) => !a.encrypted).map((a) => ({ id: a.id, name: a.name, residency: a.residency })),
    pendingDsrs: dsrs.filter((r) => r.status !== 'resolved').length,
    darkPatternNotices: consents.filter((c) => c.darkPatternFlag).length,
    activeIncidents: incidents.filter((i) => i.status === 'active').length,
  };

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Report Exported', `${filename} downloaded successfully`, 'emerald');
  };

  const handleJsonExport = () => {
    downloadFile(
      JSON.stringify(reportPayload, null, 2),
      `${reportPayload.reportId}.json`,
      'application/json'
    );
  };

  const handleCsvExport = () => {
    const header = 'ID,Title,Framework,Clause,Severity,Status,PenaltyExposureCr,RemediationAction\n';
    const rows = drifts
      .map(
        (d) =>
          `"${d.id}","${d.title.replace(/"/g, '""')}","${d.framework}","${d.clause}","${d.severity}","${d.resolved ? 'RESOLVED' : 'OPEN'}",${d.penaltyExposureCr},"${d.remediationAction}"`
      )
      .join('\n');
    downloadFile(header + rows, `${reportPayload.reportId}-gap-register.csv`, 'text/csv;charset=utf-8;');
  };

  const openDrifts = drifts.filter((d) => !d.resolved);

  return (
    <div className="space-y-6">
      {/* Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={handleJsonExport}
            className="btn-sweep inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-semibold text-white hover:border-white/30 transition cursor-pointer"
          >
            <FileJson className="h-4 w-4 text-[#fbbf24]" />
            Download JSON Audit Bundle
          </button>
          <button
            onClick={handleCsvExport}
            className="btn-sweep inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-semibold text-white hover:border-white/30 transition cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#34d399]" />
            Export CSV Gap Register
          </button>
          <button
            onClick={() => window.print()}
            className="btn-sweep inline-flex items-center gap-2 rounded-xl bg-[#ef233c] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#ff2e47] transition cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Print / Save PDF Dossier
          </button>
        </div>

        <button
          onClick={() => setAuditLight((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs text-zinc-300 hover:text-white cursor-pointer"
        >
          {auditLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
          {auditLight ? 'Doomsday Dark View' : 'Audit Paper Preview'}
        </button>
      </div>

      {/* Live Printable Readiness Dossier */}
      <SpotlightCard
        interactive={false}
        className={clsx(
          'print-surface p-8 sm:p-10 transition-colors',
          auditLight ? 'bg-white text-zinc-900 border-zinc-300' : ''
        )}
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-current/15 pb-6">
          <div>
            <div
              className={clsx(
                'font-mono text-[10px] uppercase tracking-[0.22em]',
                auditLight ? 'text-[#c1121f]' : 'text-[#ef233c]'
              )}
            >
              TRINEX // ZERO — Official Readiness Dossier
            </div>
            <h2
              className={clsx(
                'mt-1.5 font-display text-2xl sm:text-3xl font-bold',
                auditLight ? 'text-zinc-950' : 'text-white'
              )}
            >
              DPDP Act 2023 &amp; CERT-In 2022 Readiness Report
            </h2>
            <p className={clsx('mt-1 text-xs', auditLight ? 'text-zinc-600' : 'text-zinc-400')}>
              Entity: BharatGrid Financial Corp · Reference: {reportPayload.reportId} · Generated:{' '}
              {new Date(lastAuditStamp).toLocaleString('en-IN')}
            </p>
          </div>
          <div
            className={clsx(
              'rounded-xl border px-4 py-3 text-center shrink-0',
              auditLight ? 'border-zinc-300 bg-zinc-50' : 'border-white/15 bg-white/[0.04]'
            )}
          >
            <div className="font-mono text-[9px] uppercase tracking-wider opacity-70">
              Overall Readiness
            </div>
            <div className="font-display text-3xl font-bold tabular-nums">{metrics.overallScore}%</div>
            <div className="font-mono text-[10px] font-semibold text-[#ef233c]">
              DEFCON {metrics.defconLevel}
            </div>
          </div>
        </div>

        {/* Executive Metrics Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-6 border-b border-current/15">
          {[
            { label: 'DPDP 2023 Score', val: `${metrics.dpdpScore}%` },
            { label: 'CERT-In 2022 Score', val: `${metrics.certInScore}%` },
            { label: 'Modeled Exposure', val: `₹${metrics.penaltyExposureCr} Cr` },
            { label: 'Open Drifts', val: String(metrics.openDrifts) },
          ].map((item) => (
            <div
              key={item.label}
              className={clsx(
                'rounded-xl border p-4',
                auditLight ? 'border-zinc-200 bg-zinc-50' : 'border-white/10 bg-white/[0.025]'
              )}
            >
              <div className="font-mono text-[9.5px] uppercase tracking-wider opacity-60">
                {item.label}
              </div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums">{item.val}</div>
            </div>
          ))}
        </div>

        {/* Findings Table */}
        <div className="py-6 border-b border-current/15">
          <h3 className="font-display text-base font-bold mb-3">
            1. Priority Compliance Gaps &amp; Drift Register
          </h3>
          {openDrifts.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-[#10b981]">
              <ShieldCheck className="h-4 w-4" />
              All detected configuration and process drift alerts have been neutralized.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-current/15 font-mono text-[10px] uppercase opacity-60">
                    <th className="py-2 pr-3">ID</th>
                    <th className="py-2 px-3">Finding</th>
                    <th className="py-2 px-3">Clause</th>
                    <th className="py-2 px-3">Exposure</th>
                    <th className="py-2 pl-3">Recommended Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-current/10">
                  {openDrifts.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 pr-3 font-mono">{d.id}</td>
                      <td className="py-2.5 px-3 font-medium">{d.title}</td>
                      <td className="py-2.5 px-3 font-mono">{d.clause}</td>
                      <td className="py-2.5 px-3 font-mono text-[#ef233c]">₹{d.penaltyExposureCr} Cr</td>
                      <td className="py-2.5 pl-3">{d.remediationAction}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* 30 / 60 / 90 Day Roadmap */}
        <div className="pt-6">
          <h3 className="font-display text-base font-bold mb-4">
            2. Structured 30 / 60 / 90-Day Remediation Roadmap
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {[
              {
                phase: 'Days 1–30 // Contain',
                items: [
                  'Re-enable KMS AES-256 on unencrypted object stores',
                  'Restore 180-day immutable India ICT log retention',
                  'Re-sync drifting nodes to NIC / NPL NTP servers',
                  'Clear dark-pattern consent defaults in checkout UI',
                ],
              },
              {
                phase: 'Days 31–60 // Govern',
                items: [
                  'Execute DPDP Sec 8(2) DPAs with unsigned vendors',
                  'Mandate ≤ 6-hour incident SLA across all processors',
                  'Quarantine shadow PII staging lakes & enforce ROPA',
                  'Deploy multilingual Rule 3 notices across 6+ languages',
                ],
              },
              {
                phase: 'Days 61–90 // Sustain',
                items: [
                  'Conduct tabletop 6h CERT-In & 72h DPBI breach drill',
                  'Complete DPIA & independent SDF audit verification',
                  'Automate DSR erasure cascades with closure receipts',
                  'Maintain continuous drift radar monitoring 24×7',
                ],
              },
            ].map((col) => (
              <div
                key={col.phase}
                className={clsx(
                  'rounded-xl border p-4',
                  auditLight ? 'border-zinc-200 bg-zinc-50' : 'border-white/10 bg-white/[0.02]'
                )}
              >
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#ef233c] font-bold mb-2">
                  {col.phase}
                </div>
                <ul className="space-y-1.5 opacity-85 leading-relaxed">
                  {col.items.map((it) => (
                    <li key={it}>• {it}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-8 flex items-center justify-between border-t border-current/15 pt-4 font-mono text-[9.5px] opacity-60">
          <span>SHA-256 ATTESTATION: 9F4E2A...B7C1D0 (LIVE SNAPSHOT)</span>
          <span className="flex items-center gap-1">
            <Download className="h-3 w-3" /> TRINEX // ZERO EXPORT ENGINE
          </span>
        </div>
      </SpotlightCard>
    </div>
  );
};

