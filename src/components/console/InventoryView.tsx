import React, { useMemo, useState } from 'react';
import {
  Database,
  Lock,
  Unlock,
  Plus,
  ScanSearch,
  Search,
  ShieldCheck,
  AlertTriangle,
  Copy,
  Check,
  Clock,
  Globe,
  FileUp,
} from 'lucide-react';
import { useGovernance } from '../../store/GovernanceContext';
import { scanIndianPii } from '../../utils/piiScanner';
import { api } from '../../services/api';
import { SlideDrawer, SpotlightCard } from '../ui/TacticalUI';
import type { DataAsset } from '../../types/governance';
import clsx from 'clsx';

const SAMPLE_PAYLOAD = `{
  "applicant": "Arjun Mehta",
  "aadhaar": "2341 5678 9012",
  "aadhaar_valid_verhoeff": "4991 1866 5246",
  "pan": "ABCDE1234F",
  "mobile": "+91 98201 44512",
  "upi": "arjun.mehta@okicici",
  "ifsc": "HDFC0001248",
  "email": "arjun.mehta@bharatmail.in",
  "passport": "K8472910"
}`;

export const InventoryView: React.FC = () => {
  const { assets, addAsset, toggleAssetProp, pushToast, scanHistory, refreshAll } = useGovernance();
  const [tab, setTab] = useState<'inventory' | 'scanner'>('inventory');
  const [query, setQuery] = useState('');
  const [filterSens, setFilterSens] = useState<string>('ALL');
  const [selected, setSelected] = useState<DataAsset | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  // Scanner state
  const [payload, setPayload] = useState('');
  const [copiedMask, setCopiedMask] = useState(false);
  const [savingScan, setSavingScan] = useState(false);
  const [uploadingScan, setUploadingScan] = useState(false);
  const [fileScanResult, setFileScanResult] = useState<Awaited<ReturnType<typeof api.scanPiiFile>>['data'] | null>(null);
  const scanResult = useMemo(() => scanIndianPii(payload), [payload]);

  const handleSaveScanSummary = async () => {
    if (!payload.trim()) return;
    setSavingScan(true);
    try {
      const res = await api.scanPii(payload, 'Interactive Scanner', true);
      await refreshAll();
      pushToast(
        'Masked Summary Stored',
        res.message || 'Only aggregate counts and safe metadata saved.',
        'emerald'
      );
    } catch (err) {
      pushToast('Scan Save Failed', err instanceof Error ? err.message : 'Error', 'crimson');
    } finally {
      setSavingScan(false);
    }
  };

  const handleScanFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploadingScan(true);
    setFileScanResult(null);
    try {
      const response = await api.scanPiiFile(file);
      setFileScanResult(response.data);
      await refreshAll();
      pushToast(
        'File Scan Complete',
        `${response.data.totalFindings} finding(s); uploaded content was not retained.`,
        'emerald'
      );
    } catch (err) {
      pushToast('File Scan Failed', err instanceof Error ? err.message : 'Error', 'crimson');
    } finally {
      setUploadingScan(false);
    }
  };

  // Add asset form
  const [newName, setNewName] = useState('');
  const [newDept, setNewDept] = useState('Engineering');
  const [newType, setNewType] = useState<DataAsset['systemType']>('Database');
  const [newResidency, setNewResidency] = useState<DataAsset['residency']>('India (Mumbai)');
  const [newSens, setNewSens] = useState<DataAsset['sensitivity']>('High');
  const [newEncrypted, setNewEncrypted] = useState(false);
  const [newPiiText, setNewPiiText] = useState('PAN, Mobile, Email');

  const filtered = assets.filter((a) => {
    const matchQ =
      a.name.toLowerCase().includes(query.toLowerCase()) ||
      a.department.toLowerCase().includes(query.toLowerCase()) ||
      a.piiCategories.some((p) => p.toLowerCase().includes(query.toLowerCase()));
    const matchS = filterSens === 'ALL' || a.sensitivity === filterSens;
    return matchQ && matchS;
  });

  const liveSelected = selected ? assets.find((a) => a.id === selected.id) || null : null;

  const handleAddAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    addAsset({
      name: newName.trim(),
      systemType: newType,
      department: newDept,
      owner: 'Security Intake',
      recordCount: 250000,
      piiCategories: newPiiText.split(',').map((s) => s.trim()).filter(Boolean),
      sensitivity: newSens,
      residency: newResidency,
      encrypted: newEncrypted,
      consentMapped: false,
      retentionDays: 365,
      requiredRetentionDays: 180,
      ntpSynced: newResidency.startsWith('India'),
      logsInIndia180d: newResidency.startsWith('India'),
      linkedRules: ['DPDP-S8-5', 'CERT-180D'],
    });
    setNewName('');
    setAddOpen(false);
  };

  const handleCopyMasked = () => {
    navigator.clipboard.writeText(scanResult.maskedText);
    setCopiedMask(true);
    pushToast('Masked Payload Copied', 'PETs-redacted payload ready for safe sharing', 'emerald');
    setTimeout(() => setCopiedMask(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex rounded-xl border border-white/10 bg-[#0a0a0f] p-1 w-fit">
          <button
            onClick={() => setTab('inventory')}
            className={clsx(
              'flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition cursor-pointer',
              tab === 'inventory' ? 'bg-[#ef233c] text-white' : 'text-zinc-400 hover:text-white'
            )}
          >
            <Database className="h-3.5 w-3.5" />
            ROPA Inventory ({assets.length})
          </button>
          <button
            onClick={() => setTab('scanner')}
            className={clsx(
              'flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition cursor-pointer',
              tab === 'scanner' ? 'bg-[#ef233c] text-white' : 'text-zinc-400 hover:text-white'
            )}
          >
            <ScanSearch className="h-3.5 w-3.5" />
            Live Indian PII Scanner
          </button>
        </div>

        {tab === 'inventory' && (
          <button
            onClick={() => setAddOpen(true)}
            className="btn-sweep inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#050508] hover:bg-zinc-200 transition cursor-pointer w-fit"
          >
            <Plus className="h-3.5 w-3.5" />
            Register Data Store
          </button>
        )}
      </div>

      {tab === 'inventory' ? (
        <>
          {/* Filter Row */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search system name, department, or PII (Aadhaar, PAN, UPI)..."
                className="w-full rounded-xl border border-white/10 bg-[#0b0b11] pl-10 pr-4 py-2.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#ef233c]/50"
              />
            </div>
            <div className="flex items-center gap-2">
              {['ALL', 'Critical', 'High', 'Moderate'].map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => setFilterSens(lvl)}
                  className={clsx(
                    'rounded-lg border px-3 py-2 font-mono text-[10px] uppercase tracking-wider transition cursor-pointer',
                    filterSens === lvl
                      ? 'border-[#ef233c]/50 bg-[#ef233c]/15 text-white'
                      : 'border-white/10 bg-[#0b0b11] text-zinc-400 hover:text-white'
                  )}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {/* Inventory Table */}
          <SpotlightCard interactive={false} className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 bg-white/[0.015]">
                    <th className="px-5 py-3.5">System / Asset</th>
                    <th className="px-4 py-3.5">PII Categories</th>
                    <th className="px-4 py-3.5">Residency</th>
                    <th className="px-4 py-3.5 text-center">KMS</th>
                    <th className="px-4 py-3.5 text-center">Consent</th>
                    <th className="px-4 py-3.5 text-center">NTP</th>
                    <th className="px-4 py-3.5 text-center">180d Logs</th>
                    <th className="px-5 py-3.5 text-right">Records</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-xs">
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-5 py-10 text-center text-zinc-500">
                        No data assets registered yet. Click “Register Data Store” to add your first system.
                      </td>
                    </tr>
                  )}
                  {filtered.map((a) => (
                    <tr
                      key={a.id}
                      onClick={() => setSelected(a)}
                      className="hover:bg-white/[0.035] transition cursor-pointer"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={clsx(
                              'h-2 w-2 rounded-full shrink-0',
                              !a.encrypted || !a.logsInIndia180d
                                ? 'bg-[#ef233c] shadow-[0_0_8px_#ef233c]'
                                : !a.consentMapped || !a.ntpSynced
                                ? 'bg-[#f59e0b]'
                                : 'bg-[#10b981]'
                            )}
                          />
                          <div>
                            <div className="font-semibold text-white">{a.name}</div>
                            <div className="font-mono text-[10px] text-zinc-500">
                              {a.id} · {a.systemType} · {a.department}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-wrap gap-1 max-w-[230px]">
                          {a.piiCategories.slice(0, 3).map((p) => (
                            <span
                              key={p}
                              className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9.5px] text-zinc-300"
                            >
                              {p}
                            </span>
                          ))}
                          {a.piiCategories.length > 3 && (
                            <span className="font-mono text-[9.5px] text-zinc-500 self-center">
                              +{a.piiCategories.length - 3}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={clsx(
                            'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px]',
                            a.residency.startsWith('India')
                              ? 'border-[#10b981]/30 bg-[#10b981]/10 text-[#34d399]'
                              : 'border-[#f59e0b]/40 bg-[#f59e0b]/10 text-[#fbbf24]'
                          )}
                        >
                          <Globe className="h-3 w-3" />
                          {a.residency.replace('Cross-Border ', '')}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-center">
                        {a.encrypted ? (
                          <Lock className="h-4 w-4 text-[#10b981] mx-auto" />
                        ) : (
                          <Unlock className="h-4 w-4 text-[#ef233c] mx-auto" />
                        )}
                      </td>
                      <td className="px-4 py-4 text-center font-mono text-[10px]">
                        <span className={a.consentMapped ? 'text-[#34d399]' : 'text-[#ff6b7d]'}>
                          {a.consentMapped ? 'MAPPED' : 'MISSING'}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-center font-mono text-[10px]">
                        <span className={a.ntpSynced ? 'text-[#34d399]' : 'text-[#fbbf24]'}>
                          {a.ntpSynced ? 'SYNC' : 'SKEW'}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-center font-mono text-[10px]">
                        <span className={a.logsInIndia180d ? 'text-[#34d399]' : 'text-[#ff6b7d]'}>
                          {a.logsInIndia180d ? '180D' : 'GAP'}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right font-mono text-zinc-300 tabular-nums">
                        {(a.recordCount / 1_000_000).toFixed(a.recordCount < 1_000_000 ? 2 : 1)}M
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SpotlightCard>
        </>
      ) : (
        /* Live Indian PII Scanner Tab */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SpotlightCard glowColor="crimson" className="lg:col-span-6 p-6 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#ef233c]">
                  Real-Time Classification Engine
                </div>
                <h2 className="font-display text-base font-semibold text-white mt-0.5">
                  Paste Raw Log, JSON, or Support Text
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400 hover:text-white cursor-pointer">
                  <FileUp className="h-3.5 w-3.5" />
                  {uploadingScan ? 'Scanning...' : 'Scan CSV / JSON / TXT'}
                  <input
                    type="file"
                    accept=".csv,.json,.txt,text/csv,application/json,text/plain"
                    onChange={handleScanFileUpload}
                    disabled={uploadingScan}
                    className="sr-only"
                  />
                </label>
                <button
                  onClick={() => setPayload(SAMPLE_PAYLOAD)}
                  className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 hover:text-white cursor-pointer"
                >
                  Load Sample
                </button>
              </div>
            </div>
            <p className="mb-2 text-[10px] text-zinc-500">Maximum 5 MB. File contents are scanned in memory; only a masked summary is saved.</p>
            <textarea
              value={payload}
              onChange={(e) => setPayload(e.target.value)}
              rows={11}
              className="w-full flex-1 rounded-xl border border-white/12 bg-[#040406] p-4 font-mono text-xs text-zinc-200 leading-relaxed outline-none focus:border-[#ef233c]/60 resize-none"
              placeholder="Paste sample text containing Aadhaar, PAN, UPI, IFSC, Passport, Email or Indian phone number..."
            />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono text-[11px] text-zinc-400">
                Detected Entities:{' '}
                <strong className="text-white">{scanResult.findings.length}</strong>
                <span className="ml-2 text-zinc-500">({scanHistory.length} saved scan summaries)</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleSaveScanSummary}
                  disabled={!payload.trim() || savingScan}
                  className="rounded-lg border border-[#10b981]/40 bg-[#10b981]/12 px-3 py-1.5 font-mono text-[10px] font-bold text-[#34d399] hover:bg-[#10b981]/20 transition disabled:opacity-40 cursor-pointer"
                >
                  {savingScan ? 'SAVING...' : 'SAVE MASKED SUMMARY'}
                </button>
                <div
                  className={clsx(
                    'rounded-lg border px-3 py-1 font-mono text-[11px] font-bold',
                    scanResult.riskScore >= 60
                      ? 'border-[#ef233c]/45 bg-[#ef233c]/15 text-[#ff6b7d]'
                      : scanResult.riskScore >= 30
                      ? 'border-[#f59e0b]/45 bg-[#f59e0b]/15 text-[#fbbf24]'
                      : 'border-[#10b981]/40 bg-[#10b981]/12 text-[#34d399]'
                  )}
                >
                  EXPOSURE SCORE: {scanResult.riskScore}/100
                </div>
              </div>
            </div>
          </SpotlightCard>

          <div className="lg:col-span-6 space-y-5">
            {fileScanResult && (
              <SpotlightCard glowColor="silver" className="p-6">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-400">
                      Uploaded {fileScanResult.fileType.toUpperCase()} scan
                    </div>
                    <h3 className="font-display text-sm font-semibold text-white">
                      {fileScanResult.totalFindings} finding(s) · {fileScanResult.riskScore}/100 risk score
                    </h3>
                  </div>
                </div>
                {Object.entries(fileScanResult.countsByType).length > 0 && (
                  <p className="mb-3 text-xs text-zinc-400">
                    {Object.entries(fileScanResult.countsByType).map(([type, count]) => `${type}: ${count}`).join(' · ')}
                  </p>
                )}
                <div className="space-y-2 max-h-[220px] overflow-y-auto">
                  {fileScanResult.findings.map((finding, index) => (
                    <div key={`${finding.type}-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
                      <span className="text-white">{finding.type}: <span className="font-mono text-emerald-300">{finding.masked}</span></span>
                      <span className="font-mono text-zinc-400">Line {finding.line}, column {finding.column}</span>
                    </div>
                  ))}
                  {fileScanResult.findings.length === 0 && (
                    <p className="py-4 text-center text-xs text-zinc-500">No supported PII patterns detected.</p>
                  )}
                </div>
              </SpotlightCard>
            )}
            {/* Masked PETs Output */}
            <SpotlightCard glowColor="emerald" className="p-6">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#34d399]">
                    PETs Tokenized Output
                  </div>
                  <h3 className="font-display text-sm font-semibold text-white">
                    Auto-Redacted Safe Copy
                  </h3>
                </div>
                <button
                  onClick={handleCopyMasked}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-[11px] text-white hover:border-white/30 transition cursor-pointer"
                >
                  {copiedMask ? <Check className="h-3.5 w-3.5 text-[#10b981]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedMask ? 'Copied' : 'Copy Masked'}
                </button>
              </div>
              <pre className="rounded-xl border border-white/10 bg-[#040406] p-4 font-mono text-[11px] text-[#34d399]/90 overflow-x-auto whitespace-pre-wrap leading-relaxed">
                {scanResult.maskedText || 'No payload supplied.'}
              </pre>
            </SpotlightCard>

            {/* Detailed Findings List */}
            <SpotlightCard glowColor="silver" className="p-6">
              <h3 className="font-display text-sm font-semibold text-white mb-3">
                Classified Findings &amp; Verhoeff Checksum Validation
              </h3>
              <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                {scanResult.findings.map((f) => (
                  <div
                    key={f.id}
                    className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-white">{f.type}</span>
                        <span
                          className={clsx(
                            'rounded px-1.5 py-0.5 font-mono text-[9px] uppercase font-bold',
                            f.sensitivity === 'Critical'
                              ? 'bg-[#ef233c]/20 text-[#ff6b7d]'
                              : f.sensitivity === 'High'
                              ? 'bg-[#f59e0b]/20 text-[#fbbf24]'
                              : 'bg-zinc-600/30 text-zinc-300'
                          )}
                        >
                          {f.sensitivity}
                        </span>
                        {f.validChecksum !== null && (
                          <span
                            className={clsx(
                              'inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9px]',
                              f.validChecksum
                                ? 'bg-[#10b981]/20 text-[#34d399]'
                                : 'bg-zinc-700/50 text-zinc-300'
                            )}
                          >
                            {f.validChecksum ? (
                              <ShieldCheck className="h-2.5 w-2.5" />
                            ) : (
                              <AlertTriangle className="h-2.5 w-2.5" />
                            )}
                            {f.validChecksum ? 'Verhoeff Valid' : 'Checksum Fail'}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 font-mono text-[10.5px] text-zinc-400">
                        Raw: <span className="text-zinc-200">{f.value}</span> → Masked:{' '}
                        <span className="text-[#34d399]">{f.masked}</span>
                      </div>
                      <div className="mt-1 text-[10.5px] text-zinc-500">{f.dpdpNote}</div>
                    </div>
                  </div>
                ))}
                {scanResult.findings.length === 0 && (
                  <div className="py-6 text-center text-xs text-zinc-500">
                    No Indian PII patterns detected in input.
                  </div>
                )}
              </div>
            </SpotlightCard>
          </div>
        </div>
      )}

      {/* Asset Detail Drawer with Live Toggle Controls */}
      <SlideDrawer
        open={Boolean(liveSelected)}
        onClose={() => setSelected(null)}
        title={liveSelected?.name || ''}
        subtitle={liveSelected ? `${liveSelected.id} · ${liveSelected.systemType} · Owner: ${liveSelected.owner}` : ''}
      >
        {liveSelected && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <div className="font-mono text-[9.5px] uppercase text-zinc-500">Records</div>
                <div className="font-display text-xl font-bold text-white mt-0.5 tabular-nums">
                  {liveSelected.recordCount.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <div className="font-mono text-[9.5px] uppercase text-zinc-500">Residency</div>
                <div className="font-display text-sm font-semibold text-white mt-1.5">
                  {liveSelected.residency}
                </div>
              </div>
            </div>

            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500 mb-2">
                Live Technical Safeguards (Toggle to Simulate Remediation)
              </div>
              <div className="space-y-2.5">
                {[
                  { key: 'encrypted' as const, label: 'KMS AES-256 Encryption at Rest', clause: 'DPDP Sec 8(5)' },
                  { key: 'consentMapped' as const, label: 'Consent Ledger & ROPA Bound', clause: 'DPDP Sec 6' },
                  { key: 'ntpSynced' as const, label: 'NIC / NPL NTP Clock Sync', clause: 'CERT-In 70B(6)(ii)' },
                  { key: 'logsInIndia180d' as const, label: '180-Day India Immutable Logs', clause: 'CERT-In 70B(6)(iv)' },
                ].map((ctrl) => {
                  const enabled = liveSelected[ctrl.key];
                  return (
                    <button
                      key={ctrl.key}
                      onClick={() => toggleAssetProp(liveSelected.id, ctrl.key)}
                      className={clsx(
                        'w-full flex items-center justify-between rounded-xl border p-3.5 transition cursor-pointer',
                        enabled
                          ? 'border-[#10b981]/35 bg-[#10b981]/[0.08]'
                          : 'border-[#ef233c]/35 bg-[#ef233c]/[0.08]'
                      )}
                    >
                      <div className="text-left">
                        <div className="text-xs font-semibold text-white">{ctrl.label}</div>
                        <div className="font-mono text-[10px] text-zinc-400">{ctrl.clause}</div>
                      </div>
                      <span
                        className={clsx(
                          'rounded-md px-2.5 py-1 font-mono text-[10px] font-bold',
                          enabled ? 'bg-[#10b981]/25 text-[#34d399]' : 'bg-[#ef233c]/25 text-[#ff6b7d]'
                        )}
                      >
                        {enabled ? 'ENFORCED' : 'REMEDIATE'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500 mb-2">
                Discovered PII Categories
              </div>
              <div className="flex flex-wrap gap-2">
                {liveSelected.piiCategories.map((p) => (
                  <span
                    key={p}
                    className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] text-zinc-200"
                  >
                    {p}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.025] p-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Clock className="h-4 w-4 text-zinc-500" />
                Retention Policy
              </div>
              <div className="font-mono text-xs text-white">
                {liveSelected.retentionDays}d active / {liveSelected.requiredRetentionDays}d required
              </div>
            </div>
          </div>
        )}
      </SlideDrawer>

      {/* Add Data Asset Drawer */}
      <SlideDrawer
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Register New Data Store"
        subtitle="Automatically evaluates DPDP & CERT-In baseline gaps upon intake."
      >
        <form onSubmit={handleAddAsset} className="space-y-4">
          <div>
            <label className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1.5">
              System / Store Name
            </label>
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., partner-kyc-warehouse-prod"
              className="w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#ef233c]/60"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1.5">
                System Type
              </label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as DataAsset['systemType'])}
                className="w-full rounded-xl border border-white/12 bg-[#0b0b11] px-3 py-2.5 text-xs text-white outline-none"
              >
                <option>Database</option>
                <option>Object Storage</option>
                <option>SaaS / CRM</option>
                <option>API Vault</option>
                <option>Data Lake</option>
                <option>Analytics</option>
              </select>
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1.5">
                Sensitivity
              </label>
              <select
                value={newSens}
                onChange={(e) => setNewSens(e.target.value as DataAsset['sensitivity'])}
                className="w-full rounded-xl border border-white/12 bg-[#0b0b11] px-3 py-2.5 text-xs text-white outline-none"
              >
                <option>Critical</option>
                <option>High</option>
                <option>Moderate</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1.5">
                Department
              </label>
              <input
                value={newDept}
                onChange={(e) => setNewDept(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1.5">
                Residency
              </label>
              <select
                value={newResidency}
                onChange={(e) => setNewResidency(e.target.value as DataAsset['residency'])}
                className="w-full rounded-xl border border-white/12 bg-[#0b0b11] px-3 py-2.5 text-xs text-white outline-none"
              >
                <option>India (Mumbai)</option>
                <option>India (Hyderabad)</option>
                <option>India (On-Prem)</option>
                <option>Cross-Border (US)</option>
                <option>Cross-Border (EU)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1.5">
              PII Elements (comma-separated)
            </label>
            <input
              value={newPiiText}
              onChange={(e) => setNewPiiText(e.target.value)}
              className="w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none"
            />
          </div>
          <label className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={newEncrypted}
              onChange={(e) => setNewEncrypted(e.target.checked)}
              className="accent-[#10b981] h-4 w-4"
            />
            <span className="text-xs text-zinc-200">KMS AES-256 Encryption Enabled at Rest</span>
          </label>
          <button
            type="submit"
            className="btn-sweep w-full rounded-xl bg-[#ef233c] py-3 text-xs font-semibold text-white hover:bg-[#ff2e47] transition cursor-pointer"
          >
            Add Asset &amp; Run Gap Evaluation
          </button>
        </form>
      </SlideDrawer>
    </div>
  );
};
