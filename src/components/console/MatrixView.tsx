import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Search,
  Upload,
  ShieldCheck,
  ShieldAlert,
  HelpCircle,
  History,
  Fingerprint,
  FileText,
} from 'lucide-react';
import { useGovernance } from '../../store/GovernanceContext';
import { api } from '../../services/api';
import type {
  ClaimProofControl,
  ClaimProofHistoryEntry,
  ClaimStatus,
  ComplianceStatus,
  Framework,
  VerificationStatus,
} from '../../types/governance';
import { SlideDrawer, SpotlightCard } from '../ui/TacticalUI';
import clsx from 'clsx';

function ProofBadge({ status }: { status: VerificationStatus }) {
  const map: Record<VerificationStatus, { cls: string; icon: React.ReactNode; label: string }> = {
    verified: {
      cls: 'border-[#10b981]/35 bg-[#10b981]/15 text-[#34d399]',
      icon: <ShieldCheck className="h-3 w-3" />,
      label: 'VERIFIED',
    },
    contradicted: {
      cls: 'border-[#ef233c]/45 bg-[#ef233c]/18 text-[#ff6b7d]',
      icon: <ShieldAlert className="h-3 w-3" />,
      label: 'CONTRADICTED',
    },
    partially_verified: {
      cls: 'border-[#f59e0b]/40 bg-[#f59e0b]/15 text-[#fbbf24]',
      icon: <AlertTriangle className="h-3 w-3" />,
      label: 'PARTIAL PROOF',
    },
    unverified: {
      cls: 'border-white/15 bg-white/[0.05] text-zinc-400',
      icon: <HelpCircle className="h-3 w-3" />,
      label: 'UNVERIFIED',
    },
    not_applicable: {
      cls: 'border-zinc-700 bg-zinc-800/50 text-zinc-400',
      icon: <FileText className="h-3 w-3" />,
      label: 'N/A',
    },
  };
  const cfg = map[status] || map.unverified;
  return (
    <span className={clsx('inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[9.5px] font-bold', cfg.cls)}>
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

export const MatrixView: React.FC = () => {
  const { controls, claimProofControls, saveControlClaim, uploadControlEvidence, pushToast, refreshAll } = useGovernance();
  const [frameworkFilter, setFrameworkFilter] = useState<'ALL' | Framework>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ComplianceStatus>('ALL');
  const [proofFilter, setProofFilter] = useState<'ALL' | VerificationStatus>('ALL');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Claim vs Proof drawer state
  const [claimText, setClaimText] = useState('');
  const [claimStatus, setClaimStatus] = useState<ClaimStatus>('compliant');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [historyRows, setHistoryRows] = useState<ClaimProofHistoryEntry[]>([]);
  const [integrityResult, setIntegrityResult] = useState<{
    integrityValid: boolean;
    explanation: string;
    computedSha256: string | null;
    authenticityStatus: string;
  } | null>(null);

  const cpMap = useMemo(() => {
    const m: Record<string, ClaimProofControl> = {};
    for (const c of claimProofControls) m[c.controlId] = c;
    return m;
  }, [claimProofControls]);

  const openControl = async (ctrlId: string) => {
    setSelectedId(ctrlId);
    setIntegrityResult(null);
    setSelectedFile(null);
    const cp = cpMap[ctrlId];
    setClaimText(cp?.organizationalClaim || '');
    setClaimStatus(cp?.claimStatus && cp.claimStatus !== 'unassessed' ? cp.claimStatus : 'compliant');
    try {
      const h = await api.getClaimHistory(ctrlId);
      setHistoryRows(h.data);
    } catch {
      setHistoryRows([]);
    }
  };

  const selectedCtrl = controls.find((c) => c.id === selectedId) || null;
  const selectedCp = selectedId ? cpMap[selectedId] || null : null;

  const rows = useMemo(
    () =>
      controls
        .map((ctrl) => ({ ctrl, cp: cpMap[ctrl.id] }))
        .filter(({ ctrl, cp }) => {
          const matchF = frameworkFilter === 'ALL' || ctrl.framework === frameworkFilter;
          const matchS = statusFilter === 'ALL' || ctrl.status === statusFilter;
          const matchP = proofFilter === 'ALL' || (cp?.verificationStatus || 'unverified') === proofFilter;
          const matchQ =
            ctrl.title.toLowerCase().includes(query.toLowerCase()) ||
            ctrl.clause.toLowerCase().includes(query.toLowerCase()) ||
            ctrl.requirement.toLowerCase().includes(query.toLowerCase());
          return matchF && matchS && matchP && matchQ;
        }),
    [controls, cpMap, frameworkFilter, statusFilter, proofFilter, query]
  );

  const summaryCounts = useMemo(() => {
    const s = { verified: 0, contradicted: 0, partially_verified: 0, unverified: 0 };
    for (const c of claimProofControls) {
      if (c.verificationStatus in s) {
        s[c.verificationStatus as keyof typeof s] += 1;
      }
    }
    return s;
  }, [claimProofControls]);

  const handleSaveClaim = async () => {
    if (!selectedId) return;
    setSubmitting(true);
    try {
      await saveControlClaim(selectedId, claimText, claimStatus);
      const h = await api.getClaimHistory(selectedId);
      setHistoryRows(h.data);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadEvidence = async () => {
    if (!selectedId || !selectedFile) return;
    setSubmitting(true);
    try {
      await uploadControlEvidence(selectedId, selectedFile, claimText, claimStatus);
      setSelectedFile(null);
      setIntegrityResult(null);
      const h = await api.getClaimHistory(selectedId);
      setHistoryRows(h.data);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyIntegrity = async () => {
    const evId = selectedCp?.latestEvidence?.id;
    if (!evId) return;
    try {
      const res = await api.verifyIntegrity(evId);
      setIntegrityResult(res.data);
      if (!res.data.integrityValid) await refreshAll();
      pushToast(
        res.data.integrityValid ? 'Integrity Verified' : 'Integrity Mismatch',
        res.data.explanation,
        res.data.integrityValid ? 'emerald' : 'crimson'
      );
    } catch (err) {
      pushToast('Verification Failed', err instanceof Error ? err.message : 'Error', 'crimson');
    }
  };

  return (
    <div className="space-y-6">
      <p className="text-xs text-zinc-400">DPDP phased readiness assessment. Confirm commencement, applicability and evidence scope before treating a control as a legal obligation. Verification reflects submitted evidence only.</p>
      {/* Claim vs Proof Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <SpotlightCard glowColor="emerald" className="p-4">
          <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-zinc-500">Proof Verified</div>
          <div className="mt-1 font-display text-2xl font-bold text-[#34d399] tabular-nums">{summaryCounts.verified}</div>
        </SpotlightCard>
        <SpotlightCard glowColor="crimson" className="p-4">
          <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-zinc-500">Contradicted Claims</div>
          <div className="mt-1 font-display text-2xl font-bold text-[#ff6b7d] tabular-nums">{summaryCounts.contradicted}</div>
        </SpotlightCard>
        <SpotlightCard glowColor="amber" className="p-4">
          <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-zinc-500">Partially Verified</div>
          <div className="mt-1 font-display text-2xl font-bold text-[#fbbf24] tabular-nums">{summaryCounts.partially_verified}</div>
        </SpotlightCard>
        <SpotlightCard className="p-4">
          <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-zinc-500">Unverified</div>
          <div className="mt-1 font-display text-2xl font-bold text-zinc-300 tabular-nums">{summaryCounts.unverified}</div>
        </SpotlightCard>
      </div>

      {/* Controls & Search */}
      <div className="flex flex-col gap-3">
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
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'DPDP 2023', 'CERT-In 2022'] as const).map((fw) => (
              <button
                key={fw}
                onClick={() => setFrameworkFilter(fw)}
                className={clsx(
                  'rounded-lg border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider cursor-pointer transition',
                  frameworkFilter === fw ? 'border-white/30 bg-white text-[#060609] font-bold' : 'border-white/10 bg-[#0b0b11] text-zinc-400 hover:text-white'
                )}
              >
                {fw}
              </button>
            ))}
            {(['ALL', 'gap', 'partial', 'compliant', 'unassessed'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={clsx(
                  'rounded-lg border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider cursor-pointer transition',
                  statusFilter === st ? 'border-[#ef233c]/50 bg-[#ef233c]/15 text-white' : 'border-white/10 bg-[#0b0b11] text-zinc-400 hover:text-white'
                )}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[9.5px] uppercase tracking-wider text-zinc-500 mr-1">Claim vs Proof:</span>
          {(['ALL', 'contradicted', 'verified', 'partially_verified', 'unverified'] as const).map((pf) => (
            <button
              key={pf}
              onClick={() => setProofFilter(pf)}
              className={clsx(
                'rounded-lg border px-2.5 py-1 font-mono text-[9.5px] uppercase cursor-pointer transition',
                proofFilter === pf ? 'border-[#10b981]/50 bg-[#10b981]/15 text-[#34d399]' : 'border-white/10 bg-[#0b0b11] text-zinc-400 hover:text-white'
              )}
            >
              {pf.replace('_', ' ')}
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
                <th className="px-4 py-3.5">Server Evaluation</th>
                <th className="px-4 py-3.5">Claim vs Proof</th>
                <th className="px-5 py-3.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-xs">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-zinc-500">
                    No matching controls found.
                  </td>
                </tr>
              ) : (
                rows.map(({ ctrl, cp }) => (
                  <tr
                    key={ctrl.id}
                    onClick={() => openControl(ctrl.id)}
                    className="hover:bg-white/[0.03] transition cursor-pointer"
                  >
                    <td className="px-5 py-4 whitespace-nowrap">
                      <div className="font-mono text-[10px] text-[#ef233c]">{ctrl.framework}</div>
                      <div className="font-mono text-xs font-semibold text-white">{ctrl.clause}</div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="font-semibold text-white">{ctrl.title}</div>
                      <div className="text-[11px] text-zinc-500 mt-0.5">{ctrl.category} · {ctrl.maxPenaltyLabel}</div>
                    </td>
                    <td className="px-4 py-4 text-[11px] text-zinc-300 max-w-xs">{ctrl.statusReason}</td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <ProofBadge status={cp?.verificationStatus || 'unverified'} />
                      {cp?.evidenceCount ? (
                        <div className="mt-1 font-mono text-[9.5px] text-zinc-500">
                          {cp.evidenceCount} artifact(s)
                        </div>
                      ) : null}
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      {ctrl.status === 'compliant' ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#10b981]/35 bg-[#10b981]/15 px-2.5 py-1 font-mono text-[10px] font-bold text-[#34d399]">
                          <CheckCircle2 className="h-3 w-3" /> COMPLIANT
                        </span>
                      ) : ctrl.status === 'partial' ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#f59e0b]/40 bg-[#f59e0b]/15 px-2.5 py-1 font-mono text-[10px] font-bold text-[#fbbf24]">
                          <AlertTriangle className="h-3 w-3" /> PARTIAL
                        </span>
                      ) : ctrl.status === 'gap' ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#ef233c]/40 bg-[#ef233c]/15 px-2.5 py-1 font-mono text-[10px] font-bold text-[#ff6b7d]">
                          <XCircle className="h-3 w-3" /> GAP
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.04] px-2.5 py-1 font-mono text-[10px] font-bold text-zinc-400">
                          {ctrl.status.toUpperCase()}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SpotlightCard>

      {/* Claim vs Proof Drawer */}
      <SlideDrawer
        open={Boolean(selectedCtrl)}
        onClose={() => setSelectedId(null)}
        title={selectedCtrl?.title || ''}
        subtitle={
          selectedCtrl ? `${selectedCtrl.framework} · ${selectedCtrl.clause} · ${selectedCtrl.maxPenaltyLabel}` : ''
        }
      >
        {selectedCtrl && (
          <div className="space-y-5">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  Statutory Requirement
                </div>
                <ProofBadge status={selectedCp?.verificationStatus || 'unverified'} />
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-200">{selectedCtrl.requirement}</p>
            </div>

            {/* Organizational Claim Editor */}
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#ef233c]">
                1. Organizational Claim
              </div>
              <select
                value={claimStatus}
                onChange={(e) => setClaimStatus(e.target.value as ClaimStatus)}
                className="w-full rounded-lg border border-white/12 bg-[#0b0b11] px-3 py-2 text-xs text-white outline-none"
              >
                <option value="compliant">Claim: Compliant</option>
                <option value="partial">Claim: Partially Compliant</option>
                <option value="gap">Claim: Known Gap</option>
                <option value="not_applicable">Claim: Not Applicable</option>
              </select>
              <textarea
                rows={3}
                value={claimText}
                onChange={(e) => setClaimText(e.target.value)}
                placeholder="Describe what your organization claims for this control (e.g., 'All production S3 buckets enforce KMS AES-256 and block public access')..."
                className="w-full rounded-lg border border-white/12 bg-[#040406] p-3 text-xs text-white outline-none focus:border-[#ef233c]/60 resize-none"
              />
              <button
                onClick={handleSaveClaim}
                disabled={submitting}
                className="rounded-lg border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white hover:bg-white/10 transition cursor-pointer disabled:opacity-50"
              >
                Save Claim
              </button>
            </div>

            {/* Evidence Upload & Automated Proof Validation */}
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#34d399]">
                2. Submit Structured Evidence (Claim vs Proof)
              </div>
              <p className="text-[11px] text-zinc-400">{selectedCtrl.expectedEvidenceHint}</p>
              <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-black/40 p-4 text-xs text-zinc-300 hover:border-[#ef233c]/50 cursor-pointer transition">
                <Upload className="h-4 w-4 text-[#ef233c]" />
                <span>{selectedFile ? selectedFile.name : 'Choose JSON, CSV, YAML, CONF, INI, TOML, or TXT (max 5 MB)'}</span>
                <input
                  type="file"
                  accept=".json,.csv,.yaml,.yml,.ini,.conf,.toml,.txt"
                  className="hidden"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                />
              </label>
              <button
                onClick={handleUploadEvidence}
                disabled={!selectedFile || submitting}
                className="btn-sweep w-full rounded-lg bg-[#ef233c] py-2.5 text-xs font-semibold text-white hover:bg-[#ff2e47] transition disabled:opacity-40 cursor-pointer"
              >
                {submitting ? 'Validating Evidence...' : 'Upload & Validate Evidence'}
              </button>
            </div>

            {/* Validation Findings + Integrity vs Authenticity */}
            {selectedCp?.automatedValidationResult?.summary && (
              <div className="rounded-xl border border-white/10 bg-[#050508] p-4 space-y-3">
                <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                  3. Automated Validation Result
                </div>
                <p
                  className={clsx(
                    'text-xs font-semibold leading-relaxed',
                    selectedCp.verificationStatus === 'contradicted'
                      ? 'text-[#ff6b7d]'
                      : selectedCp.verificationStatus === 'verified'
                      ? 'text-[#34d399]'
                      : 'text-[#fbbf24]'
                  )}
                >
                  {selectedCp.automatedValidationResult.summary}
                </p>

                {selectedCp.automatedValidationResult.checks?.length ? (
                  <div className="space-y-1.5">
                    {selectedCp.automatedValidationResult.checks.map((chk, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-2.5 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">{chk.check}</span>
                          <span
                            className={clsx(
                              'font-mono text-[9.5px] font-bold uppercase',
                              chk.result === 'pass'
                                ? 'text-[#34d399]'
                                : chk.result === 'fail'
                                ? 'text-[#ff6b7d]'
                                : 'text-[#fbbf24]'
                            )}
                          >
                            {chk.result}
                          </span>
                        </div>
                        <div className="mt-0.5 text-zinc-400">{chk.detail}</div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {selectedCp.latestEvidence && (
                  <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3 space-y-2 text-[10.5px] font-mono">
                    <div className="flex items-center justify-between text-zinc-300">
                      <span className="flex items-center gap-1.5">
                        <Fingerprint className="h-3.5 w-3.5 text-[#34d399]" />
                        {selectedCp.latestEvidence.originalFilename}
                      </span>
                      <button
                        onClick={handleVerifyIntegrity}
                        className="text-[#34d399] underline cursor-pointer"
                      >
                        Re-verify SHA-256
                      </button>
                    </div>
                    <div className="text-zinc-500 break-all">
                      SHA-256: <span className="text-zinc-300">{selectedCp.latestEvidence.sha256Hash}</span>
                    </div>
                    <div className="text-[#fbbf24]">
                      Authenticity: {selectedCp.latestEvidence.authenticityStatus}
                    </div>
                    <div className="text-zinc-500 leading-snug font-sans">
                      {selectedCp.integrityVsAuthenticityNote}
                    </div>
                    {integrityResult && (
                      <div
                        className={clsx(
                          'rounded border px-2.5 py-1.5',
                          integrityResult.integrityValid
                            ? 'border-[#10b981]/35 bg-[#10b981]/10 text-[#34d399]'
                            : 'border-[#ef233c]/40 bg-[#ef233c]/10 text-[#ff6b7d]'
                        )}
                      >
                        {integrityResult.explanation}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Append-Only Audit History */}
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                <History className="h-3.5 w-3.5" />
                Append-Only Verification History ({historyRows.length})
              </div>
              {historyRows.length === 0 ? (
                <div className="text-xs text-zinc-500">No claim or evidence events recorded yet.</div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {historyRows.map((h) => (
                    <div key={h.id} className="rounded-lg border border-white/[0.07] bg-black/40 p-2.5 text-[10.5px]">
                      <div className="flex items-center justify-between font-mono">
                        <span className="text-white uppercase">{h.eventType.replace('_', ' ')}</span>
                        <span className="text-zinc-500">{new Date(h.createdAt).toLocaleString('en-IN')}</span>
                      </div>
                      <div className="mt-1 font-mono text-zinc-400">
                        {h.previousStatus || 'none'} → <strong className="text-white">{h.newStatus}</strong>
                        {h.actorEmail ? ` · ${h.actorEmail}` : ''}
                      </div>
                      <div className="mt-0.5 font-mono text-[9.5px] text-zinc-600 truncate">
                        chain: {h.entryHash.slice(0, 18)}…
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </SlideDrawer>
    </div>
  );
};
