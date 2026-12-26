import React, { useEffect, useState } from 'react';
import { Download, FileJson, FileSpreadsheet, Printer, ShieldCheck, Sun, Moon, History } from 'lucide-react';
import { useGovernance } from '../../store/GovernanceContext';
import { api, downloadReport } from '../../services/api';
import { SpotlightCard } from '../ui/TacticalUI';
import clsx from 'clsx';

export const ReportsView: React.FC = () => {
  const { metrics, drifts, organization, auditLogs, pushToast } = useGovernance();
  const [auditLight, setAuditLight] = useState(false);
  const [dossierMeta, setDossierMeta] = useState<{ reportId?: string; generatedAt?: string; snapshotSha256?: string }>({});

  useEffect(() => {
    api
      .getDossier()
      .then((res) => {
        const d = res.data;
        setDossierMeta({
          reportId: String(d.reportId || ''),
          generatedAt: String(d.generatedAt || ''),
          snapshotSha256: String(d.snapshotSha256 || ''),
        });
      })
      .catch(() => {});
  }, [metrics.lastAuditStamp]);

  const openDrifts = drifts.filter((d) => !d.resolved);

  const downloadFromApi = async (kind: 'json' | 'csv') => {
    try {
      const blob = await downloadReport(kind);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${dossierMeta.reportId || 'pramaanix-report'}.${kind}`;
      a.click();
      URL.revokeObjectURL(url);
      pushToast('Report Exported', `${kind.toUpperCase()} bundle generated from live database.`, 'emerald');
    } catch (err) {
      pushToast('Export Failed', err instanceof Error ? err.message : 'Error', 'crimson');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => downloadFromApi('json')}
            className="btn-sweep inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-semibold text-white hover:border-white/30 transition cursor-pointer"
          >
            <FileJson className="h-4 w-4 text-[#fbbf24]" />
            Download JSON Audit Bundle
          </button>
          <button
            onClick={() => downloadFromApi('csv')}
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

      <SpotlightCard
        interactive={false}
        className={clsx('print-surface p-8 sm:p-10 transition-colors', auditLight ? 'bg-white text-zinc-900 border-zinc-300' : '')}
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-current/15 pb-6">
          <div>
            <div className={clsx('font-mono text-[10px] uppercase tracking-[0.22em]', auditLight ? 'text-[#c1121f]' : 'text-[#ef233c]')}>
              PRAMAANIX — Internal Readiness Dossier
            </div>
            <h2 className={clsx('mt-1.5 font-display text-2xl sm:text-3xl font-bold', auditLight ? 'text-zinc-950' : 'text-white')}>
              DPDP Act 2023 &amp; CERT-In 2022 Readiness Report
            </h2>
            <p className={clsx('mt-1 text-xs', auditLight ? 'text-zinc-600' : 'text-zinc-400')}>
              Entity: {organization?.name || 'Organization'} · Ref: {dossierMeta.reportId || 'PENDING'} · Generated:{' '}
              {dossierMeta.generatedAt ? new Date(dossierMeta.generatedAt).toLocaleString('en-IN') : '—'}
            </p>
          </div>
          <div className={clsx('rounded-xl border px-4 py-3 text-center shrink-0', auditLight ? 'border-zinc-300 bg-zinc-50' : 'border-white/15 bg-white/[0.04]')}>
            <div className="font-mono text-[9px] uppercase tracking-wider opacity-70">Internal Score</div>
            <div className="font-display text-3xl font-bold tabular-nums">
              {metrics.overallScore === null ? '—' : `${metrics.overallScore}%`}
            </div>
            <div className="font-mono text-[10px] font-semibold text-[#ef233c]">
              {metrics.defconLevel ? `DEFCON ${metrics.defconLevel}` : 'UNASSESSED'}
            </div>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-[#f59e0b]/35 bg-[#f59e0b]/10 p-3 text-[11px] text-[#fbbf24]">
          {metrics.disclaimer}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-6 border-b border-current/15">
          {[
            { label: 'DPDP 2023 Score', val: metrics.dpdpScore === null ? '—' : `${metrics.dpdpScore}%` },
            { label: 'CERT-In 2022 Score', val: metrics.certInScore === null ? '—' : `${metrics.certInScore}%` },
            { label: 'Modeled Exposure', val: metrics.hasData ? `₹${metrics.penaltyExposureCr} Cr` : 'Not assessed' },
            { label: 'Open Drifts', val: String(metrics.openDrifts) },
          ].map((item) => (
            <div key={item.label} className={clsx('rounded-xl border p-4', auditLight ? 'border-zinc-200 bg-zinc-50' : 'border-white/10 bg-white/[0.025]')}>
              <div className="font-mono text-[9.5px] uppercase tracking-wider opacity-60">{item.label}</div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums">{item.val}</div>
            </div>
          ))}
        </div>

        <div className="py-6 border-b border-current/15">
          <h3 className="font-display text-base font-bold mb-3">1. Compliance Gaps &amp; Drift Register</h3>
          {openDrifts.length === 0 ? (
            <div className="flex items-center gap-2 text-xs opacity-75">
              <ShieldCheck className="h-4 w-4" />
              No open drift findings recorded in the current database snapshot.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-current/15 font-mono text-[10px] uppercase opacity-60">
                    <th className="py-2 pr-3">ID</th>
                    <th className="py-2 px-3">Finding</th>
                    <th className="py-2 px-3">Clause</th>
                    <th className="py-2 px-3">Origin</th>
                    <th className="py-2 px-3">Exposure</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-current/10">
                  {openDrifts.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 pr-3 font-mono">{d.id}</td>
                      <td className="py-2.5 px-3 font-medium">{d.title}</td>
                      <td className="py-2.5 px-3 font-mono">{d.clause}</td>
                      <td className="py-2.5 px-3 font-mono">{d.isSimulated ? 'SIMULATED' : 'LIVE'}</td>
                      <td className="py-2.5 px-3 font-mono text-[#ef233c]">₹{d.penaltyExposureCr} Cr</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="py-6 border-b border-current/15">
          <h3 className="font-display text-base font-bold mb-3 flex items-center gap-2">
            <History className="h-4 w-4" /> 2. Recent Append-Only Audit Events ({auditLogs.length})
          </h3>
          {auditLogs.length === 0 ? (
            <div className="text-xs opacity-70">No audit events recorded yet.</div>
          ) : (
            <div className="space-y-1.5 max-h-56 overflow-y-auto font-mono text-[10.5px]">
              {auditLogs.slice(0, 20).map((log) => (
                <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-current/10 py-1.5">
                  <span>
                    {log.action} · {log.resourceType} {log.isSimulated ? '[SIM]' : ''}
                  </span>
                  <span className="opacity-60">
                    {log.entryHash.slice(0, 14)}… · {new Date(log.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-current/15 pt-4 font-mono text-[9.5px] opacity-70">
          <span className="break-all">
            SNAPSHOT SHA-256: {dossierMeta.snapshotSha256 || 'NOT COMPUTED'}
          </span>
          <span className="flex items-center gap-1">
            <Download className="h-3 w-3" /> PRAMAANIX EXPORT ENGINE
          </span>
        </div>
      </SpotlightCard>
    </div>
  );
};
