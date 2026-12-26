import React, { useState } from 'react';
import { Building2, CheckCircle2, Globe, ShieldAlert, FileSignature, Clock, Plus } from 'lucide-react';
import { useGovernance } from '../../store/GovernanceContext';
import type { VendorRecord } from '../../types/governance';
import { SlideDrawer, SpotlightCard } from '../ui/TacticalUI';
import clsx from 'clsx';

export const VendorsView: React.FC = () => {
  const { vendors, vendorRiskScore, updateVendor, addVendor } = useGovernance();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [vName, setVName] = useState('');
  const [vCat, setVCat] = useState('Cloud Processor');
  const [vCountry, setVCountry] = useState('India');
  const [vDpa, setVDpa] = useState(false);
  const [vSla, setVSla] = useState(24);
  const selected: VendorRecord | null = vendors.find((v) => v.id === selectedId) || null;

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SpotlightCard className="p-5">
          <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-zinc-500">
            Monitored Processors
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-white">{vendors.length}</div>
          <div className="mt-1 text-xs text-zinc-400">Accountable under DPDP Sec 8(2)</div>
        </SpotlightCard>
        <SpotlightCard glowColor="crimson" className="p-5">
          <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-zinc-500">
            Missing DPA / Addendum
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-[#ff6b7d]">
            {vendors.filter((v) => !v.dpaSigned).length}
          </div>
          <div className="mt-1 text-xs text-zinc-400">Immediate statutory liability</div>
        </SpotlightCard>
        <SpotlightCard glowColor="amber" className="p-5">
          <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-zinc-500">
            Breach SLA &gt; 6 Hours
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-[#fbbf24]">
            {vendors.filter((v) => v.breachSlaHours > 6).length}
          </div>
          <div className="mt-1 text-xs text-zinc-400">Blocks CERT-In 6h reporting</div>
        </SpotlightCard>
      </div>

      <div className="flex justify-end">
        <button
          onClick={() => setAddOpen(true)}
          className="btn-sweep inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#050508] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Processor
        </button>
      </div>

      {/* Vendor Risk Cards Grid */}
      {vendors.length === 0 ? (
        <SpotlightCard className="p-10 text-center">
          <Building2 className="h-8 w-8 text-zinc-500 mx-auto mb-3" />
          <div className="font-display text-base font-semibold text-white">No Vendors Registered Yet</div>
          <p className="text-xs text-zinc-400 mt-1">
            Add external processors to compute server-side DPDP Sec 8(2) risk scores.
          </p>
        </SpotlightCard>
      ) : null}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {vendors.map((v) => {
          const score = vendorRiskScore(v);
          const tone = score >= 60 ? 'crimson' : score >= 35 ? 'amber' : 'emerald';
          return (
            <SpotlightCard
              key={v.id}
              glowColor={tone}
              className="p-5 cursor-pointer flex flex-col justify-between"
              onClick={() => setSelectedId(v.id)}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                      <Building2 className="h-4 w-4 text-zinc-300" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-semibold text-white truncate">
                        {v.name}
                      </h3>
                      <div className="font-mono text-[10px] text-zinc-500 truncate">
                        {v.id} · {v.category}
                      </div>
                    </div>
                  </div>
                  <div
                    className={clsx(
                      'shrink-0 rounded-lg border px-2 py-1 font-mono text-xs font-bold tabular-nums',
                      score >= 60
                        ? 'border-[#ef233c]/40 bg-[#ef233c]/15 text-[#ff6b7d]'
                        : score >= 35
                        ? 'border-[#f59e0b]/40 bg-[#f59e0b]/15 text-[#fbbf24]'
                        : 'border-[#10b981]/35 bg-[#10b981]/12 text-[#34d399]'
                    )}
                  >
                    {score}
                  </div>
                </div>

                {/* Risk Meter */}
                <div className="mt-4 h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${score}%`,
                      backgroundColor: score >= 60 ? '#ef233c' : score >= 35 ? '#f59e0b' : '#10b981',
                    }}
                  />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 font-mono text-[10px]">
                  <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-2">
                    <span className="text-zinc-500 block">DPA Status</span>
                    <span className={v.dpaSigned ? 'text-[#34d399] font-bold' : 'text-[#ff6b7d] font-bold'}>
                      {v.dpaSigned ? 'SIGNED' : 'MISSING'}
                    </span>
                  </div>
                  <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-2">
                    <span className="text-zinc-500 block">Breach SLA</span>
                    <span className={v.breachSlaHours <= 6 ? 'text-[#34d399] font-bold' : 'text-[#fbbf24] font-bold'}>
                      {v.breachSlaHours} hrs
                    </span>
                  </div>
                  <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-2">
                    <span className="text-zinc-500 block">Cert</span>
                    <span className={v.certStatus === 'Expired' ? 'text-[#ff6b7d] font-bold' : 'text-zinc-200'}>
                      {v.certStatus.replace('ISO 27001 + ', 'ISO+')}
                    </span>
                  </div>
                  <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-2">
                    <span className="text-zinc-500 block">Region</span>
                    <span className={v.residencyCompliant ? 'text-[#34d399]' : 'text-[#fbbf24]'}>
                      {v.country}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-white/[0.07] pt-3 text-[10.5px] text-zinc-500">
                <span>{(v.principalsImpacted / 1e6).toFixed(1)}M records shared</span>
                <span className="font-mono text-zinc-300">
                  {v.offboardingFlagged ? 'OFFBOARDING' : 'Inspect →'}
                </span>
              </div>
            </SpotlightCard>
          );
        })}
      </div>

      {/* Vendor Remediation Drawer */}
      <SlideDrawer
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected?.name || ''}
        subtitle={selected ? `${selected.id} · ${selected.category} · ${selected.dpdpSection}` : ''}
      >
        {selected && (
          <div className="space-y-5">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 flex items-center justify-between">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  Calculated Risk Score
                </div>
                <div className="font-display text-3xl font-bold text-white mt-0.5 tabular-nums">
                  {vendorRiskScore(selected)} / 100
                </div>
              </div>
              {vendorRiskScore(selected) >= 60 ? (
                <ShieldAlert className="h-8 w-8 text-[#ef233c]" />
              ) : (
                <CheckCircle2 className="h-8 w-8 text-[#10b981]" />
              )}
            </div>

            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500 mb-2">
                Contractual &amp; Technical Controls (Click to Enforce)
              </div>
              <div className="space-y-2.5">
                <button
                  onClick={() =>
                    updateVendor(
                      selected.id,
                      { dpaSigned: !selected.dpaSigned },
                      `${selected.name} DPA ${!selected.dpaSigned ? 'executed' : 'revoked'}`
                    )
                  }
                  className={clsx(
                    'w-full flex items-center justify-between rounded-xl border p-3.5 text-xs transition cursor-pointer',
                    selected.dpaSigned
                      ? 'border-[#10b981]/35 bg-[#10b981]/[0.08]'
                      : 'border-[#ef233c]/40 bg-[#ef233c]/[0.08]'
                  )}
                >
                  <span className="flex items-center gap-2 font-medium text-white">
                    <FileSignature className="h-4 w-4 text-zinc-300" />
                    DPDP Data Processing Agreement (Sec 8(2))
                  </span>
                  <span className="font-mono text-[10px] font-bold text-white">
                    {selected.dpaSigned ? 'SIGNED' : 'SIGN DPA'}
                  </span>
                </button>

                <button
                  onClick={() =>
                    updateVendor(
                      selected.id,
                      { breachSlaHours: selected.breachSlaHours <= 6 ? 24 : 4 },
                      `${selected.name} breach SLA updated to ${selected.breachSlaHours <= 6 ? '24h' : '4h'}`
                    )
                  }
                  className={clsx(
                    'w-full flex items-center justify-between rounded-xl border p-3.5 text-xs transition cursor-pointer',
                    selected.breachSlaHours <= 6
                      ? 'border-[#10b981]/35 bg-[#10b981]/[0.08]'
                      : 'border-[#f59e0b]/40 bg-[#f59e0b]/[0.08]'
                  )}
                >
                  <span className="flex items-center gap-2 font-medium text-white">
                    <Clock className="h-4 w-4 text-zinc-300" />
                    Incident Notification SLA (≤ 6h CERT-In)
                  </span>
                  <span className="font-mono text-[10px] font-bold text-white">
                    {selected.breachSlaHours}h → {selected.breachSlaHours <= 6 ? 'OK' : 'SET 4h'}
                  </span>
                </button>

                <button
                  onClick={() =>
                    updateVendor(
                      selected.id,
                      { certStatus: 'ISO 27001 + SOC2' },
                      `${selected.name} ISO 27001 + SOC2 attestation verified`
                    )
                  }
                  className={clsx(
                    'w-full flex items-center justify-between rounded-xl border p-3.5 text-xs transition cursor-pointer',
                    selected.certStatus === 'ISO 27001 + SOC2'
                      ? 'border-[#10b981]/35 bg-[#10b981]/[0.08]'
                      : 'border-white/15 bg-white/[0.03]'
                  )}
                >
                  <span className="font-medium text-white">Security Certification ({selected.certStatus})</span>
                  <span className="font-mono text-[10px] font-bold text-[#34d399]">
                    {selected.certStatus === 'ISO 27001 + SOC2' ? 'VERIFIED' : 'VERIFY'}
                  </span>
                </button>

                <button
                  onClick={() =>
                    updateVendor(
                      selected.id,
                      { residencyCompliant: !selected.residencyCompliant },
                      `${selected.name} India residency routing updated`
                    )
                  }
                  className={clsx(
                    'w-full flex items-center justify-between rounded-xl border p-3.5 text-xs transition cursor-pointer',
                    selected.residencyCompliant
                      ? 'border-[#10b981]/35 bg-[#10b981]/[0.08]'
                      : 'border-[#f59e0b]/40 bg-[#f59e0b]/[0.08]'
                  )}
                >
                  <span className="flex items-center gap-2 font-medium text-white">
                    <Globe className="h-4 w-4 text-zinc-300" />
                    India Residency / Cross-Border Safeguard
                  </span>
                  <span className="font-mono text-[10px] font-bold text-white">
                    {selected.residencyCompliant ? 'COMPLIANT' : 'ENFORCE'}
                  </span>
                </button>
              </div>
            </div>

            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500 mb-2">
                Personal Data Elements Shared
              </div>
              <div className="flex flex-wrap gap-2">
                {selected.dataShared.map((item) => (
                  <span
                    key={item}
                    className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] text-zinc-200"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>

            <button
              onClick={() =>
                updateVendor(
                  selected.id,
                  { offboardingFlagged: !selected.offboardingFlagged },
                  `${selected.name} ${!selected.offboardingFlagged ? 'flagged for controlled offboarding' : 'restored to active pool'}`
                )
              }
              className="w-full rounded-xl border border-[#ef233c]/40 bg-[#ef233c]/10 py-2.5 text-xs font-semibold text-[#ff7d8d] hover:bg-[#ef233c]/20 transition cursor-pointer"
            >
              {selected.offboardingFlagged ? 'Cancel Offboarding Hold' : 'Flag Processor for Offboarding & Data Purge'}
            </button>
          </div>
        )}
      </SlideDrawer>

      <SlideDrawer open={addOpen} onClose={() => setAddOpen(false)} title="Add External Processor">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!vName.trim()) return;
            await addVendor({
              name: vName.trim(),
              category: vCat,
              country: vCountry,
              dataShared: [],
              principalsImpacted: 0,
              dpaSigned: vDpa,
              breachSlaHours: Number(vSla) || 24,
              certStatus: 'Self-Attested',
              residencyCompliant: vCountry.toLowerCase() === 'india',
              subProcessorCount: 0,
              dpdpSection: 'Sec 8(2)',
              offboardingFlagged: false,
            });
            setVName('');
            setAddOpen(false);
          }}
        >
          <input
            required
            value={vName}
            onChange={(e) => setVName(e.target.value)}
            placeholder="Vendor / Processor Name"
            className="w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none"
          />
          <input
            value={vCat}
            onChange={(e) => setVCat(e.target.value)}
            placeholder="Category"
            className="w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              value={vCountry}
              onChange={(e) => setVCountry(e.target.value)}
              placeholder="Country"
              className="w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none"
            />
            <input
              type="number"
              min={1}
              value={vSla}
              onChange={(e) => setVSla(Number(e.target.value))}
              placeholder="Breach SLA hrs"
              className="w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input type="checkbox" checked={vDpa} onChange={(e) => setVDpa(e.target.checked)} />
            Signed DPA executed (DPDP Sec 8(2))
          </label>
          <button type="submit" className="w-full rounded-xl bg-[#ef233c] py-2.5 text-xs font-semibold text-white cursor-pointer">
            Save Vendor &amp; Compute Risk Score
          </button>
        </form>
      </SlideDrawer>
    </div>
  );
};
