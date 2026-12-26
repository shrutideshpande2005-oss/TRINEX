import React, { useEffect, useState } from 'react';
import { CheckSquare, Square, Siren, Clock, FileText, Radio, ShieldCheck } from 'lucide-react';
import { useGovernance } from '../../store/GovernanceContext';
import { SeverityPill, SlideDrawer, SpotlightCard } from '../ui/TacticalUI';
import clsx from 'clsx';

function formatCountdown(targetMs: number, nowMs: number): { label: string; expired: boolean; pct: number } {
  const diff = targetMs - nowMs;
  if (diff <= 0) return { label: 'SLA BREACHED', expired: true, pct: 100 };
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  return {
    label: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`,
    expired: false,
    pct: 0,
  };
}

export const IncidentsView: React.FC = () => {
  const { incidents, toggleIncidentCheck, triggerIncidentDrill, markIncidentReported } = useGovernance();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [draftId, setDraftId] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const draftInc = incidents.find((i) => i.id === draftId) || null;
  const activeInc = incidents.find((i) => i.status === 'active') || incidents[0];

  const certClock = activeInc
    ? formatCountdown(activeInc.detectedAtMs + activeInc.certInWindowHours * 3600000, nowMs)
    : { label: '06:00:00', expired: false, pct: 0 };
  const dpbClock = activeInc
    ? formatCountdown(activeInc.detectedAtMs + activeInc.dpbWindowHours * 3600000, nowMs)
    : { label: '72:00:00', expired: false, pct: 0 };

  return (
    <div className="space-y-6">
      {/* Doomsday Dual Countdown Banner */}
      <SpotlightCard glowColor="crimson" active={Boolean(activeInc && activeInc.status === 'active')} className="p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#ff6b7d]">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              Statutory Breach Response Clocks
            </div>
            <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-white">
              {activeInc && activeInc.status === 'active'
                ? activeInc.title
                : 'No Active Breach — Standby Mode'}
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Synchronized against NTP stratum <span className="font-mono text-zinc-200">samay1.nic.in</span> &amp;{' '}
              <span className="font-mono text-zinc-200">time.nplindia.org</span>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 shrink-0">
            <div className="rounded-xl border border-[#ef233c]/45 bg-[#ef233c]/12 px-5 py-3.5 text-center min-w-[165px]">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-[#ff7d8d]">
                CERT-In 6H Limit
              </div>
              <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums">
                {activeInc?.status === 'active' ? certClock.label : 'STANDBY'}
              </div>
              <div className="mt-0.5 font-mono text-[9px] text-zinc-400">IT Act Sec 70B(6)</div>
            </div>

            <div className="rounded-xl border border-[#f59e0b]/40 bg-[#f59e0b]/10 px-5 py-3.5 text-center min-w-[165px]">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-[#fbbf24]">
                DPBI 72H Limit
              </div>
              <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums">
                {activeInc?.status === 'active' ? dpbClock.label : 'STANDBY'}
              </div>
              <div className="mt-0.5 font-mono text-[9px] text-zinc-400">DPDP Sec 8(6)</div>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-white/[0.08] pt-4">
          <button
            onClick={triggerIncidentDrill}
            className="btn-sweep inline-flex items-center gap-2 rounded-xl bg-[#ef233c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#ff2e47] transition cursor-pointer"
          >
            <Siren className="h-3.5 w-3.5" />
            Trigger Incident Drill
          </button>
          <span className="font-mono text-[10px] text-zinc-500">
            NTP Offset: <strong className="text-[#34d399]">+4.2ms (PASS)</strong> · 180d India Log Vault:{' '}
            <strong className="text-[#fbbf24]">7 / 8 Clusters OK</strong>
          </span>
        </div>
      </SpotlightCard>

      {/* Incident Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {incidents.map((inc) => {
          const doneCount = inc.checklist.filter((c) => c.done).length;
          const pct = Math.round((doneCount / inc.checklist.length) * 100);
          return (
            <SpotlightCard
              key={inc.id}
              glowColor={inc.status === 'active' ? 'crimson' : 'emerald'}
              interactive={false}
              className="p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[10px] text-zinc-500">{inc.id}</span>
                    <SeverityPill severity={inc.severity} />
                    <span
                      className={clsx(
                        'rounded px-2 py-0.5 font-mono text-[9.5px] uppercase font-bold',
                        inc.status === 'active'
                          ? 'bg-[#ef233c]/20 text-[#ff6b7d]'
                          : 'bg-[#10b981]/20 text-[#34d399]'
                      )}
                    >
                      {inc.status}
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
                  <span
                    key={d}
                    className="rounded border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[9.5px] text-zinc-300"
                  >
                    {d}
                  </span>
                ))}
              </div>

              {/* War Room Checklist */}
              <div className="mt-5">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-zinc-500 mb-2">
                  <span>Containment &amp; Filing Playbook</span>
                  <span className="text-white">{doneCount}/{inc.checklist.length} ({pct}%)</span>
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
                      {item.done ? (
                        <CheckSquare className="h-4 w-4 text-[#10b981] shrink-0" />
                      ) : (
                        <Square className="h-4 w-4 text-zinc-500 shrink-0" />
                      )}
                      <span className={item.done ? 'line-through text-zinc-400' : ''}>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2.5 border-t border-white/[0.08] pt-4">
                <button
                  onClick={() => setDraftId(inc.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3.5 py-2 text-xs font-medium text-white hover:border-white/30 transition cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Preview Annexure-I Draft
                </button>
                {inc.status === 'active' && (
                  <button
                    onClick={() => markIncidentReported(inc.id)}
                    className="btn-sweep inline-flex items-center gap-1.5 rounded-lg bg-[#10b981] px-3.5 py-2 text-xs font-semibold text-[#04140d] hover:bg-[#34d399] transition cursor-pointer"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Log CERT-In &amp; DPBI Filing
                  </button>
                )}
              </div>
            </SpotlightCard>
          );
        })}
      </div>

      {/* Annexure-I Preview Drawer */}
      <SlideDrawer
        open={Boolean(draftInc)}
        onClose={() => setDraftId(null)}
        title="CERT-In Annexure-I Incident Intimation Draft"
        subtitle={draftInc ? `${draftInc.id} · Pre-filled for incident@cert-in.org.in` : ''}
      >
        {draftInc && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#10b981]/30 bg-[#10b981]/[0.07] p-3 flex items-center gap-2 font-mono text-[10.5px] text-[#34d399]">
              <Clock className="h-4 w-4" />
              Timestamp anchored to NIC Stratum-1 NTP (IST / UTC+05:30)
            </div>
            <pre className="rounded-xl border border-white/12 bg-[#040406] p-4 font-mono text-[11px] text-zinc-200 whitespace-pre-wrap leading-relaxed">
{`TO: incident@cert-in.org.in
SUBJECT: [INITIAL INTIMATION] ${draftInc.id} — Cyber Security Incident (Dir. 70B(6))

1. Reporting Entity: BharatGrid Financial Corp (India)
2. Designated PoC: CISO Office / ciso@bharatgrid.in
3. Incident Reference: ${draftInc.id}
4. Severity Classification: ${draftInc.severity.toUpperCase()}
5. Attack Vector: ${draftInc.vector}
6. Affected Systems & Data: ${draftInc.dataExposed.join(', ')}
7. Estimated Data Principals: ${draftInc.affectedPrincipals.toLocaleString('en-IN')}
8. Detection Timestamp (NIC NTP): ${new Date(draftInc.detectedAtMs).toISOString()}
9. Containment Actions Completed: ${draftInc.checklist.filter((c) => c.done).length} / ${draftInc.checklist.length}
10. DPDP Sec 8(6) Parallel Filing Status: ${draftInc.status.toUpperCase()}

Note: Detailed forensic RCA & 180-day Mumbai log archive hash will follow within statutory window.`}
            </pre>
          </div>
        )}
      </SlideDrawer>
    </div>
  );
};

