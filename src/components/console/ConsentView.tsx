import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Languages,
  ShieldCheck,
  Clock,
  Plus,
} from 'lucide-react';
import { useGovernance } from '../../store/GovernanceContext';
import { api } from '../../services/api';
import type { ConsentRecord } from '../../types/governance';
import { SlideDrawer, SpotlightCard } from '../ui/TacticalUI';
import clsx from 'clsx';

const LANGS: ConsentRecord['language'][] = ['English', 'Hindi', 'Tamil', 'Marathi', 'Bengali', 'Telugu'];

export const ConsentView: React.FC = () => {
  const {
    consents,
    dsrs,
    patchConsent,
    advanceDsr,
    resolveErasureDsr,
    addConsent,
    addDsr,
    organization,
    metrics,
  } = useGovernance();
  const [previewLang, setPreviewLang] = useState<ConsentRecord['language']>('English');
  const [noticeAccepted, setNoticeAccepted] = useState<null | 'accepted' | 'withdrawn'>(null);
  const [templates, setTemplates] = useState<
    Record<ConsentRecord['language'], { title: string; body: string; ctaAccept: string; ctaWithdraw: string }> | null
  >(null);
  const [addConsentOpen, setAddConsentOpen] = useState(false);
  const [addDsrOpen, setAddDsrOpen] = useState(false);
  const [cPurpose, setCPurpose] = useState('');
  const [cChannel, setCChannel] = useState('Web Portal');
  const [cLang, setCLang] = useState<ConsentRecord['language']>('English');
  const [cDark, setCDark] = useState(false);
  const [dName, setDName] = useState('');
  const [dMasked, setDMasked] = useState('DP-***00');
  const [dType, setDType] = useState<'Erasure' | 'Access' | 'Correction' | 'Grievance' | 'Consent Withdrawal'>('Erasure');
  const [proofDsrId, setProofDsrId] = useState<string | null>(null);
  const [proofType, setProofType] = useState<'rescan' | 'deletion_record'>('rescan');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofSubmitting, setProofSubmitting] = useState(false);

  useEffect(() => {
    api
      .noticeTemplates()
      .then((res) => setTemplates(res.data))
      .catch(() => setTemplates(null));
  }, [organization?.name]);

  const notice = templates?.[previewLang] || {
    title: 'DPDP Rule 3 — Itemized Personal Data Notice',
    body: `${organization?.name || 'Your organization'} collects specified personal data strictly for stated purposes.`,
    ctaAccept: 'Give Affirmative Consent',
    ctaWithdraw: 'Withdraw Consent',
  };
  const openDsrs = dsrs.filter((r) => r.status !== 'resolved').length;
  const darkCount = consents.filter((c) => c.darkPatternFlag).length;

  return (
    <div className="space-y-6">
      {/* Top KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SpotlightCard className="p-4">
          <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-zinc-500">
            Active Consent Tokens
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-white">
            {metrics.totalConsentTokens >= 1_000_000
              ? `${(metrics.totalConsentTokens / 1_000_000).toFixed(2)}M`
              : metrics.totalConsentTokens.toLocaleString('en-IN')}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#34d399]">{consents.length} registered journey(s)</div>
        </SpotlightCard>
        <SpotlightCard glowColor={darkCount > 0 ? 'crimson' : 'emerald'} className="p-4">
          <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-zinc-500">
            Dark Pattern Alerts
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-white">{darkCount}</div>
          <div className="mt-0.5 font-mono text-[10px] text-[#ff6b7d]">
            {darkCount > 0 ? 'Violates DPDP Sec 6(1)' : 'All notices clean'}
          </div>
        </SpotlightCard>
        <SpotlightCard glowColor="amber" className="p-4">
          <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-zinc-500">
            Open DSR / Erasure
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-white">{openDsrs}</div>
          <div className="mt-0.5 font-mono text-[10px] text-[#fbbf24]">Cascading to processors</div>
        </SpotlightCard>
        <SpotlightCard className="p-4">
          <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-zinc-500">
            Supported Languages
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-white">6+</div>
          <div className="mt-0.5 font-mono text-[10px] text-zinc-400">Eighth Schedule ready</div>
        </SpotlightCard>
      </div>

      {/* Consent Ledger + Multilingual Rule 3 Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <SpotlightCard interactive={false} className="xl:col-span-7 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                Purpose Registry
              </div>
              <h2 className="font-display text-base font-semibold text-white mt-0.5">
                Consent Lifecycle &amp; Dark-Pattern Audit
              </h2>
            </div>
            <button
              onClick={() => setAddConsentOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </div>

          <div className="space-y-3">
            {consents.length === 0 && (
              <div className="py-8 text-center text-xs text-zinc-500">
                No consent purposes registered yet. Click “Add” to create your first record.
              </div>
            )}
            {consents.map((c) => (
              <div
                key={c.id}
                className={clsx(
                  'rounded-xl border p-4 transition',
                  c.darkPatternFlag
                    ? 'border-[#ef233c]/40 bg-[#ef233c]/[0.06]'
                    : 'border-white/[0.08] bg-white/[0.02]'
                )}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[10px] text-zinc-500">{c.id}</span>
                      <span className="text-xs font-semibold text-white">{c.purpose}</span>
                      {c.darkPatternFlag ? (
                        <span className="inline-flex items-center gap-1 rounded bg-[#ef233c]/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#ff6b7d]">
                          <AlertTriangle className="h-2.5 w-2.5" /> DARK PATTERN
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded bg-[#10b981]/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#34d399]">
                          <ShieldCheck className="h-2.5 w-2.5" /> RULE 3 OK
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 font-mono text-[10px] text-zinc-400">
                      {c.channel} · {c.language} · {c.noticeVersion}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-zinc-500">
                      Active: <strong className="text-zinc-200">{(c.activeCount / 1e6).toFixed(2)}M</strong> ·
                      Withdrawn: <strong className="text-zinc-300">{(c.withdrawnCount / 1e3).toFixed(1)}K</strong>
                    </div>
                  </div>
                  {c.darkPatternFlag && (
                    <button
                      onClick={() => patchConsent(c.id)}
                      className="btn-sweep shrink-0 rounded-lg border border-[#10b981]/40 bg-[#10b981]/15 px-3 py-2 text-[11px] font-semibold text-[#34d399] hover:bg-[#10b981]/25 transition cursor-pointer"
                    >
                      Patch Notice
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </SpotlightCard>

        {/* Multilingual Notice Preview */}
        <SpotlightCard glowColor="emerald" className="xl:col-span-5 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#34d399]">
                  Rule 3 Simulator
                </div>
                <h2 className="font-display text-base font-semibold text-white mt-0.5">
                  Multilingual Notice Preview
                </h2>
              </div>
              <Languages className="h-4 w-4 text-[#34d399]" />
            </div>

            <div className="flex flex-wrap gap-1.5 mb-4">
              {LANGS.map((l) => (
                <button
                  key={l}
                  onClick={() => {
                    setPreviewLang(l);
                    setNoticeAccepted(null);
                  }}
                  className={clsx(
                    'rounded-lg border px-2.5 py-1 font-mono text-[10px] transition cursor-pointer',
                    previewLang === l
                      ? 'border-white/30 bg-white text-[#060609] font-bold'
                      : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white'
                  )}
                >
                  {l}
                </button>
              ))}
            </div>

            <div className="rounded-xl border border-white/12 bg-[#050508] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[9.5px] uppercase tracking-wider text-zinc-500">
                  {organization?.name || 'Organization'} Notice Preview
                </span>
                <span className="rounded bg-[#10b981]/15 px-1.5 py-0.5 font-mono text-[9px] text-[#34d399]">
                  Unbundled
                </span>
              </div>
              <h3 className="font-display text-sm font-bold text-white leading-snug">
                {notice.title}
              </h3>
              <p className="text-xs leading-relaxed text-zinc-300">{notice.body}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                <button
                  onClick={() => setNoticeAccepted('accepted')}
                  className="rounded-lg bg-[#10b981] px-3 py-2 text-[11px] font-semibold text-[#04140d] hover:bg-[#34d399] transition cursor-pointer"
                >
                  {notice.ctaAccept}
                </button>
                <button
                  onClick={() => setNoticeAccepted('withdrawn')}
                  className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-[11px] font-medium text-zinc-200 hover:border-[#ef233c]/50 hover:text-[#ff6b7d] transition cursor-pointer"
                >
                  {notice.ctaWithdraw}
                </button>
              </div>
              {noticeAccepted && (
                <div
                  className={clsx(
                    'rounded-lg border px-3 py-2 font-mono text-[10px]',
                    noticeAccepted === 'accepted'
                      ? 'border-[#10b981]/35 bg-[#10b981]/10 text-[#34d399]'
                      : 'border-[#ef233c]/35 bg-[#ef233c]/10 text-[#ff6b7d]'
                  )}
                >
                  {noticeAccepted === 'accepted'
                    ? '✓ Signed consent artifact recorded in immutable ledger (SHA-256).'
                    : '✓ Withdrawal broadcast queued to 4 downstream processors.'}
                </div>
              )}
            </div>
          </div>
        </SpotlightCard>
      </div>

      {/* Data Principal Rights & Grievance Queue */}
      <SpotlightCard interactive={false} className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
              DPDP Sections 11–14
            </div>
            <h2 className="font-display text-base font-semibold text-white mt-0.5">
              Data Principal Rights (Erasure, Access &amp; Grievance Queue)
            </h2>
          </div>
          <button
            onClick={() => setAddDsrOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Log DSR
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] font-mono text-[10px] uppercase tracking-[0.15em] text-zinc-500">
                <th className="py-3 pr-4">Ticket</th>
                <th className="py-3 px-4">Principal</th>
                <th className="py-3 px-4">Request Type</th>
                <th className="py-3 px-4">Channel</th>
                <th className="py-3 px-4">SLA Clock</th>
                <th className="py-3 px-4">Stage</th>
                <th className="py-3 pl-4 text-right">Workflow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-xs">
              {dsrs.map((r) => (
                <tr key={r.id} className="hover:bg-white/[0.025] transition">
                  <td className="py-3.5 pr-4 font-mono text-zinc-300">{r.id}</td>
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-white">{r.name}</div>
                    <div className="font-mono text-[10px] text-zinc-500">{r.principalMasked}</div>
                    {r.erasureProofSha256 && (
                      <div className="mt-1.5 max-w-[240px] space-y-0.5 text-[9px] text-zinc-400">
                        <div className="font-semibold text-amber-300">{r.erasureProofLabel}</div>
                        <div className="break-all font-mono">SHA-256: {r.erasureProofSha256}</div>
                        <div>
                          Reviewer: {r.erasureProofReviewer} ·{' '}
                          {r.erasureProofType === 'rescan' ? 'Re-scan result' : 'Deletion record'}
                        </div>
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="rounded border border-white/12 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-zinc-200">
                      {r.type}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-zinc-400">{r.channel}</td>
                  <td className="py-3.5 px-4">
                    <span
                      className={clsx(
                        'inline-flex items-center gap-1 font-mono text-[11px]',
                        r.status === 'resolved'
                          ? 'text-[#34d399]'
                          : r.slaHoursRemaining <= 6
                          ? 'text-[#ff6b7d] font-bold'
                          : 'text-[#fbbf24]'
                      )}
                    >
                      <Clock className="h-3 w-3" />
                      {r.status === 'resolved' ? 'CLOSED' : `${r.slaHoursRemaining}h left`}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={clsx(
                        'rounded-md border px-2 py-0.5 font-mono text-[9.5px] uppercase font-bold',
                        r.status === 'resolved'
                          ? 'border-[#10b981]/35 bg-[#10b981]/15 text-[#34d399]'
                          : r.status === 'cascading'
                          ? 'border-[#f59e0b]/35 bg-[#f59e0b]/15 text-[#fbbf24]'
                          : 'border-white/15 bg-white/[0.05] text-zinc-300'
                      )}
                    >
                      {r.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-3.5 pl-4 text-right">
                    {r.status === 'resolved' ? (
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#34d399]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {r.type === 'Erasure' ? 'Proof recorded' : 'Resolved'}
                      </span>
                    ) : (
                      <button
                        onClick={() => {
                          if (r.type === 'Erasure' && r.status === 'cascading') {
                            setProofDsrId(r.id);
                            setProofType('rescan');
                            setProofFile(null);
                          } else {
                            void advanceDsr(r.id);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-[11px] font-medium text-white hover:border-[#10b981]/50 hover:text-[#34d399] transition cursor-pointer"
                      >
                        {r.type === 'Erasure' && r.status === 'cascading' ? 'Resolve with proof' : 'Advance'}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SpotlightCard>

      <SlideDrawer open={addConsentOpen} onClose={() => setAddConsentOpen(false)} title="Add Consent Purpose">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!cPurpose.trim()) return;
            await addConsent({
              purpose: cPurpose.trim(),
              channel: cChannel,
              language: cLang,
              activeCount: 0,
              withdrawnCount: 0,
              noticeVersion: 'v1.0',
              darkPatternFlag: cDark,
              itemized: !cDark,
            });
            setCPurpose('');
            setAddConsentOpen(false);
          }}
        >
          <input
            required
            value={cPurpose}
            onChange={(e) => setCPurpose(e.target.value)}
            placeholder="Purpose (e.g., Account Onboarding)"
            className="w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none"
          />
          <input
            value={cChannel}
            onChange={(e) => setCChannel(e.target.value)}
            placeholder="Channel"
            className="w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none"
          />
          <select
            value={cLang}
            onChange={(e) => setCLang(e.target.value as ConsentRecord['language'])}
            className="w-full rounded-xl border border-white/12 bg-[#0b0b11] px-3 py-2.5 text-xs text-white outline-none"
          >
            {LANGS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input type="checkbox" checked={cDark} onChange={(e) => setCDark(e.target.checked)} />
            Flag dark pattern / bundled notice
          </label>
          <button type="submit" className="w-full rounded-xl bg-[#ef233c] py-2.5 text-xs font-semibold text-white cursor-pointer">
            Save Consent Purpose
          </button>
        </form>
      </SlideDrawer>

      <SlideDrawer open={addDsrOpen} onClose={() => setAddDsrOpen(false)} title="Log DSR Request">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!dName.trim()) return;
            await addDsr({
              name: dName.trim(),
              principalMasked: dMasked,
              type: dType,
              channel: 'Web Portal',
              slaHours: 72,
              systemsCount: 1,
            });
            setDName('');
            setAddDsrOpen(false);
          }}
        >
          <input
            required
            value={dName}
            onChange={(e) => setDName(e.target.value)}
            placeholder="Data Principal Label / Name"
            className="w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none"
          />
          <input
            required
            value={dMasked}
            onChange={(e) => setDMasked(e.target.value)}
            placeholder="Masked Reference (e.g., DP-***42A)"
            className="w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none"
          />
          <select
            value={dType}
            onChange={(e) => setDType(e.target.value as typeof dType)}
            className="w-full rounded-xl border border-white/12 bg-[#0b0b11] px-3 py-2.5 text-xs text-white outline-none"
          >
            <option>Erasure</option>
            <option>Access</option>
            <option>Correction</option>
            <option>Grievance</option>
            <option>Consent Withdrawal</option>
          </select>
          <button type="submit" className="w-full rounded-xl bg-[#ef233c] py-2.5 text-xs font-semibold text-white cursor-pointer">
            Create DSR Ticket
          </button>
        </form>
      </SlideDrawer>

      <SlideDrawer
        open={Boolean(proofDsrId)}
        onClose={() => {
          if (!proofSubmitting) {
            setProofDsrId(null);
            setProofFile(null);
          }
        }}
        title="Resolve Erasure Request with Proof"
      >
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!proofDsrId || !proofFile) return;
            setProofSubmitting(true);
            try {
              await resolveErasureDsr(proofDsrId, proofType, proofFile);
              setProofDsrId(null);
              setProofFile(null);
            } finally {
              setProofSubmitting(false);
            }
          }}
        >
          <label className="block space-y-1.5 text-xs text-zinc-300">
            Proof type
            <select
              value={proofType}
              onChange={(e) => setProofType(e.target.value as 'rescan' | 'deletion_record')}
              className="w-full rounded-xl border border-white/12 bg-[#0b0b11] px-3 py-2.5 text-xs text-white outline-none"
            >
              <option value="rescan">Uploaded re-scan result</option>
              <option value="deletion_record">Deletion record</option>
            </select>
          </label>
          <label className="block space-y-1.5 text-xs text-zinc-300">
            Sanitized proof file (max 5 MB)
            <input
              required
              type="file"
              accept=".json,.csv,.yaml,.yml,.ini,.conf,.toml,.txt"
              onChange={(e) => setProofFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-zinc-300 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-xs file:text-white"
            />
          </label>
          <p className="text-[11px] leading-relaxed text-zinc-400">
            Upload a sanitized re-scan summary or deletion record. Do not include raw personal data.
            Only the SHA-256 fingerprint and reviewer are saved; uploaded bytes are not retained.
            This is self-submitted evidence, not independent verification.
          </p>
          <button
            type="submit"
            disabled={!proofFile || proofSubmitting}
            className="w-full rounded-xl bg-[#1d5c85] py-2.5 text-xs font-semibold text-white disabled:opacity-40"
          >
            {proofSubmitting ? 'Recording proof…' : 'Upload proof and resolve'}
          </button>
        </form>
      </SlideDrawer>
    </div>
  );
};
