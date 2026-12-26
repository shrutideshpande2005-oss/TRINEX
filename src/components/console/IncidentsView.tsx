import React, { useEffect, useState } from 'react';
import { CheckSquare, Square, Siren, Clock, FileText, Radio, ShieldCheck, Plus } from 'lucide-react';
import { useGovernance } from '../../store/GovernanceContext';
import { api } from '../../services/api';
import { SeverityPill, SlideDrawer, SpotlightCard } from '../ui/TacticalUI';
import clsx from 'clsx';

function formatCountdown(targetMs: number, nowMs: number): { label: string; expired: boolean } {
  const diff = targetMs - nowMs;
  if (diff <= 0) return { label: 'SLA ELAPSED', expired: true };
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  return {
    label: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`,
    expired: false,
  };
}

export const IncidentsView: React.FC = () => {
  const {
    incidents,
    toggleIncidentCheck,
    triggerIncidentDrill,
    createRealIncident,
    updateIncidentFiling,
    metrics,
    organization,
    pushToast,
  } = useGovernance();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [draftText, setDraftText] = useState<string>('');
  const [draftId, setDraftId] = useState<string | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [vector, setVector] = useState('');
  const [severity, setSeverity] = useState<'critical' | 'high' | 'medium' | 'low'>('high');
  const [principals, setPrincipals] = useState(0);
  const [dataExposed, setDataExposed] = useState('');
  const [filingIncId, setFilingIncId] = useState<string | null>(null);
  const [certRef, setCertRef] = useState('');
  const [dpbiRef, setDpbiRef] = useState('');
  const [extVerified, setExtVerified] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const draftInc = incidents.find((i) => i.id === draftId) || null;
  const activeReal = incidents.find((i) => i.status === 'active' && !i.isSimulated);
  const bannerInc = activeReal || incidents.find((i) => i.status === 'active');

  const certClock = bannerInc
    ? formatCountdown(bannerInc.detectedAtMs + bannerInc.certInWindowHours * 3600000, nowMs)
    : { label: 'STANDBY', expired: false };
  const dpbClock = bannerInc
    ? formatCountdown(bannerInc.detectedAtMs + bannerInc.dpbWindowHours * 3600000, nowMs)
    : { label: 'STANDBY', expired: false };

  const openDraft = async (incId: string) => {
    setDraftId(incId);
    setDraftText('Loading draft...');
    try {
      const res = await api.getAnnexureDraft(incId);
      setDraftText(res.data.draft);
    } catch (err) {
      setDraftText(err instanceof Error ? err.message : 'Unable to generate draft.');
    }
  };

  return (
    <div className="space-y-6">
      <SpotlightCard
        glowColor={activeReal ? 'crimson' : bannerInc?.isSimulated ? 'amber' : 'silver'}
        active={Boolean(activeReal)}
        className="p-6"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#ff6b7d]">
              <Radio className="h-3.5 w-3.5" />
              Statutory Breach Response Clocks
            </div>
            <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-white">
              {bannerInc ? bannerInc.title : 'No Active Incident — Standby Mode'}
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              {bannerInc?.isSimulated
                ? 'Active timer belongs to a SIMULATED DRILL — not a real organizational incident.'
                : `Configured NTP reference: ${organization?.ntpReference || 'Not configured yet (set in organization profile)'}`}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 shrink-0">
            <div className="rounded-xl border border-[#ef233c]/45 bg-[#ef233c]/12 px-5 py-3.5 text-center min-w-[165px]">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-[#ff7d8d]">CERT-In 6H Limit</div>
              <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums">{certClock.label}</div>
              <div className="mt-0.5 font-mono text-[9px] text-zinc-400">IT Act Sec 70B(6)</div>
            </div>
            <div className="rounded-xl border border-[#f59e0b]/40 bg-[#f59e0b]/10 px-5 py-3.5 text-center min-w-[165px]">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-[#fbbf24]">Board detailed follow-up · 72h readiness</div>
              <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums">{dpbClock.label}</div>
              <div className="mt-0.5 font-mono text-[9px] text-zinc-400">DPDP Sec 8(6)</div>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-white/[0.08] pt-4">
          <button
            onClick={() => setLogOpen(true)}
            className="btn-sweep inline-flex items-center gap-2 rounded-xl bg-[#ef233c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#ff2e47] transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Log Real Incident
          </button>
          <button
            onClick={triggerIncidentDrill}
            className="inline-flex items-center gap-2 rounded-xl border border-[#f59e0b]/45 bg-[#f59e0b]/12 px-4 py-2 text-xs font-semibold text-[#fbbf24] hover:bg-[#f59e0b]/20 transition cursor-pointer"
          >
            <Siren className="h-3.5 w-3.5" />
            Trigger Simulated Drill
          </button>
          <span className="font-mono text-[10px] text-zinc-500">
            180d India Log Assets:{' '}
            <strong className="text-zinc-200">
              {metrics.logsCompliantAssets} / {metrics.assetCount}
            </strong>
            {' · '}NTP Flagged:{' '}
            <strong className="text-zinc-200">
              {metrics.ntpCompliantAssets} / {metrics.assetCount}
            </strong>
          </span>
        </div>
      </SpotlightCard>

      {incidents.length === 0 ? (
        <SpotlightCard className="p-10 text-center">
          <Siren className="h-8 w-8 text-zinc-500 mx-auto mb-3" />
          <div className="font-display text-base font-semibold text-white">No Incidents or Drills Recorded</div>
          <p className="text-xs text-zinc-400 mt-1">
            Use “Log Real Incident” for actual events or “Trigger Simulated Drill” for labeled tabletop exercises.
          </p>
        </SpotlightCard>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {incidents.map((inc) => {
            const doneCount = inc.checklist.filter((c) => c.done).length;
            const pct = inc.checklist.length ? Math.round((doneCount / inc.checklist.length) * 100) : 0;
            return (
              <SpotlightCard
                key={inc.id}
                glowColor={inc.isSimulated ? 'amber' : inc.status === 'active' ? 'crimson' : 'emerald'}
                interactive={false}
                className="p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[10px] text-zinc-500">{inc.id}</span>
                      <span
                        className={clsx(
                          'rounded px-2 py-0.5 font-mono text-[9.5px] uppercase font-bold',
                          inc.isSimulated
                            ? 'bg-[#f59e0b]/20 text-[#fbbf24] border border-[#f59e0b]/40'
                            : 'bg-[#ef233c]/20 text-[#ff6b7d] border border-[#ef233c]/40'
                        )}
                      >
                        {inc.isSimulated ? 'SIMULATED DRILL' : 'REAL INCIDENT'}
                      </span>
                      <SeverityPill severity={inc.severity} />
                      <span className="rounded bg-white/[0.06] px-2 py-0.5 font-mono text-[9.5px] uppercase text-zinc-300">
                        Filing: {inc.filingStatus.replace('_', ' ')}
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-base font-bold text-white">{inc.title}</h3>
                    <p className="mt-1 text-xs text-zinc-400">
                      Vector: {inc.vector} · {inc.affectedPrincipals.toLocaleString('en-IN')} principals
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {inc.dataExposed.map((d) => (
                    <span key={d} className="rounded border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[9.5px] text-zinc-300">
                      {d}
                    </span>
                  ))}
                </div>

                <div className="mt-5">
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-zinc-500 mb-2">
                    <span>Containment &amp; Filing Checklist</span>
                    <span className="text-white">
                      {doneCount}/{inc.checklist.length} ({pct}%)
                    </span>
                  </div>
                  <div className="space-y-2">
                    {inc.checklist.map((item) => (
                      <button
                        key={item.id}
                        onClick={() => toggleIncidentCheck(inc.id, item.id)}
                        className={clsx(
                          'w-full flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs transition cursor-pointer',
                          item.done
                            ? 'border-[#10b981]/30 bg-[#10b981]/[0.06] text-zinc-300'
                            : 'border-white/[0.08] bg-white/[0.02] text-white hover:border-white/20'
                        )}
                      >
                        {item.done ? <CheckSquare className="h-4 w-4 text-[#10b981] shrink-0" /> : <Square className="h-4 w-4 text-zinc-500 shrink-0" />}
                        <span className={item.done ? 'line-through text-zinc-400' : ''}>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-2.5 border-t border-white/[0.08] pt-4">
                  <button
                    onClick={() => openDraft(inc.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3.5 py-2 text-xs font-medium text-white hover:border-white/30 transition cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Preview Annexure-I Draft
                  </button>
                  {!inc.isSimulated && inc.filingStatus !== 'submitted_verified' && (
                    <button
                      onClick={() => {
                        setFilingIncId(inc.id);
                        setCertRef(inc.certInFilingRef || '');
                        setDpbiRef(inc.dpbiFilingRef || '');
                        setExtVerified(false);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#10b981]/40 bg-[#10b981]/12 px-3.5 py-2 text-xs font-semibold text-[#34d399] cursor-pointer"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Record Filing Reference
                    </button>
                  )}
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      )}

      {/* Annexure-I Draft Drawer */}
      <SlideDrawer
        open={Boolean(draftInc)}
        onClose={() => setDraftId(null)}
        title="CERT-In Annexure-I Draft (NOT Transmitted)"
        subtitle={draftInc ? `${draftInc.id} · Draft preview only` : ''}
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-[#f59e0b]/35 bg-[#f59e0b]/10 p-3 flex items-center gap-2 font-mono text-[10.5px] text-[#fbbf24]">
            <Clock className="h-4 w-4 shrink-0" />
            PRAMAANIX generates drafts internally and NEVER transmits emails to CERT-In or DPBI automatically.
          </div>
          <pre className="rounded-xl border border-white/12 bg-[#040406] p-4 font-mono text-[11px] text-zinc-200 whitespace-pre-wrap leading-relaxed">
            {draftText}
          </pre>
        </div>
      </SlideDrawer>

      {/* Log Real Incident Drawer */}
      <SlideDrawer open={logOpen} onClose={() => setLogOpen(false)} title="Log Real Organizational Incident">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!title.trim() || !vector.trim()) return;
            await createRealIncident({
              title: title.trim(),
              vector: vector.trim(),
              severity,
              affectedPrincipals: Number(principals) || 0,
              dataExposed: dataExposed.split(',').map((s) => s.trim()).filter(Boolean),
            });
            setTitle('');
            setVector('');
            setDataExposed('');
            setLogOpen(false);
          }}
        >
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Incident Title" className="w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none" />
          <input required value={vector} onChange={(e) => setVector(e.target.value)} placeholder="Attack / Exposure Vector" className="w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none" />
          <div className="grid grid-cols-2 gap-3">
            <select value={severity} onChange={(e) => setSeverity(e.target.value as typeof severity)} className="w-full rounded-xl border border-white/12 bg-[#0b0b11] px-3 py-2.5 text-xs text-white outline-none">
              <option value="critical">critical</option>
              <option value="high">high</option>
              <option value="medium">medium</option>
              <option value="low">low</option>
            </select>
            <input type="number" min={0} value={principals} onChange={(e) => setPrincipals(Number(e.target.value))} placeholder="Affected principals" className="w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none" />
          </div>
          <input value={dataExposed} onChange={(e) => setDataExposed(e.target.value)} placeholder="Data categories (comma-separated)" className="w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none" />
          <button type="submit" className="w-full rounded-xl bg-[#ef233c] py-2.5 text-xs font-semibold text-white cursor-pointer">
            Log Real Incident
          </button>
        </form>
      </SlideDrawer>

      {/* Filing Verification Drawer */}
      <SlideDrawer open={Boolean(filingIncId)} onClose={() => setFilingIncId(null)} title="Record External Filing Status">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!filingIncId) return;
            if (extVerified && !certRef.trim() && !dpbiRef.trim()) {
              pushToast('Reference Required', 'Provide an actual acknowledgment reference to mark verified.', 'amber');
              return;
            }
            await updateIncidentFiling(filingIncId, {
              filingStatus: extVerified ? 'submitted_verified' : 'submitted_unverified',
              certInFilingRef: certRef.trim() || undefined,
              dpbiFilingRef: dpbiRef.trim() || undefined,
              externalVerified: extVerified,
            });
            setFilingIncId(null);
          }}
        >
          <p className="text-xs text-zinc-400">
            Enter actual regulator acknowledgment IDs only after filing externally. This platform does not send regulatory notices.
          </p>
          <input value={certRef} onChange={(e) => setCertRef(e.target.value)} placeholder="CERT-In Acknowledgment Ref (optional)" className="w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none" />
          <input value={dpbiRef} onChange={(e) => setDpbiRef(e.target.value)} placeholder="DPBI Acknowledgment Ref (optional)" className="w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none" />
          <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
            <input type="checkbox" checked={extVerified} onChange={(e) => setExtVerified(e.target.checked)} />
            I confirm this submission was actually made and verified externally
          </label>
          <button type="submit" className="w-full rounded-xl bg-[#10b981] py-2.5 text-xs font-semibold text-[#04140d] cursor-pointer">
            Save Filing Status
          </button>
        </form>
      </SlideDrawer>
    </div>
  );
};
