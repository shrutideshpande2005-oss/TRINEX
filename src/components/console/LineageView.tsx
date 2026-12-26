import React, { useState } from 'react';
import { Lock, ShieldCheck, AlertTriangle, Globe2, Clock } from 'lucide-react';
import { useGovernance } from '../../store/GovernanceContext';
import { SpotlightCard } from '../ui/TacticalUI';
import clsx from 'clsx';

export const LineageView: React.FC = () => {
  const { flowNodes, flowEdges, toggleFlowEdge, toggleFlowNode } = useGovernance();
  const [selectedNodeId, setSelectedNodeId] = useState<string>('');
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  const selectedNode = flowNodes.find((n) => n.id === selectedNodeId) || (!selectedEdgeId ? flowNodes[0] : undefined);
  const selectedEdge = flowEdges.find((e) => e.id === selectedEdgeId);

  if (flowNodes.length === 0) {
    return (
      <SpotlightCard className="p-10 text-center">
        <div className="font-display text-base font-semibold text-white">No Data Flow Lineage Mapped Yet</div>
        <p className="mt-2 text-xs text-zinc-400 max-w-md mx-auto">
          Add lineage nodes and edges via the API (<code className="font-mono text-zinc-300">/api/v1/lineage</code>)
          to visualize personal-data flows, encryption, and cross-border egress across your real systems.
        </p>
      </SpotlightCard>
    );
  }

  const tierLabels = [
    { x: 90, title: 'COLLECTION SOURCES' },
    { x: 340, title: 'CONSENT & PROCESSING' },
    { x: 610, title: 'DATA STORES / VAULTS' },
    { x: 870, title: 'EXTERNAL PROCESSORS' },
  ];

  const nonCompliantEdges = flowEdges.filter((e) => !e.encrypted || !e.consentVerified).length;

  return (
    <div className="space-y-5">
      {/* Legend Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
          <span className="flex items-center gap-2">
            <span className="h-0.5 w-5 bg-[#10b981]" /> Compliant Encrypted
          </span>
          <span className="flex items-center gap-2">
            <span className="h-0.5 w-5 bg-[#ef233c]" /> Critical / Unencrypted or Unconsented
          </span>
          <span className="flex items-center gap-2">
            <span className="h-0.5 w-5 border-t border-dashed border-[#f59e0b]" /> Cross-Border Egress
          </span>
        </div>
        <div className="font-mono text-[11px]">
          <span className="text-zinc-500">Flagged Flows: </span>
          <span className={nonCompliantEdges > 0 ? 'text-[#ff6b7d] font-bold' : 'text-[#34d399] font-bold'}>
            {nonCompliantEdges} / {flowEdges.length}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Interactive SVG Flow Canvas */}
        <SpotlightCard interactive={false} className="xl:col-span-8 p-4 sm:p-5 overflow-x-auto">
          <svg
            viewBox="0 0 1000 500"
            className="w-full min-w-[780px] h-auto select-none"
          >
            <defs>
              <filter id="glowRed" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <filter id="glowGreen" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="2.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Tier Column Headers */}
            {tierLabels.map((t) => (
              <g key={t.title}>
                <line
                  x1={t.x}
                  y1={42}
                  x2={t.x}
                  y2={470}
                  stroke="rgba(255,255,255,0.035)"
                  strokeDasharray="4 6"
                />
                <text
                  x={t.x}
                  y={26}
                  textAnchor="middle"
                  fill="#52525b"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                  letterSpacing="1.6"
                >
                  {t.title}
                </text>
              </g>
            ))}

            {/* Animated Edges */}
            {flowEdges.map((edge) => {
              const from = flowNodes.find((n) => n.id === edge.from);
              const to = flowNodes.find((n) => n.id === edge.to);
              if (!from || !to) return null;
              const x1 = from.x + 84;
              const y1 = from.y;
              const x2 = to.x - 84;
              const y2 = to.y;
              const cx = (x1 + x2) / 2;
              const d = `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`;
              const isRisk = !edge.encrypted || !edge.consentVerified;
              const isSel = selectedEdgeId === edge.id;
              const stroke = isRisk ? '#ef233c' : '#10b981';

              return (
                <g
                  key={edge.id}
                  onClick={() => {
                    setSelectedEdgeId(edge.id);
                    setSelectedNodeId('');
                  }}
                  className="cursor-pointer"
                >
                  {/* Wide hit target */}
                  <path d={d} stroke="transparent" strokeWidth={18} fill="none" />
                  {/* Base line */}
                  <path
                    d={d}
                    stroke={stroke}
                    strokeOpacity={isSel ? 0.9 : 0.25}
                    strokeWidth={isSel ? 3.2 : 2}
                    fill="none"
                  />
                  {/* Moving packet dash */}
                  <path
                    d={d}
                    stroke={isRisk ? '#ff5c70' : '#34d399'}
                    strokeWidth={isSel ? 3 : 2}
                    fill="none"
                    className={edge.crossBorder ? 'animate-flow-dash' : 'animate-flow-dash-slow'}
                    filter={isRisk ? 'url(#glowRed)' : 'url(#glowGreen)'}
                  />
                  {/* Edge label pill */}
                  <g transform={`translate(${cx}, ${(y1 + y2) / 2 - 8})`}>
                    <rect
                      x={-42}
                      y={-9}
                      width={84}
                      height={16}
                      rx={4}
                      fill="#07070c"
                      stroke={isSel ? stroke : 'rgba(255,255,255,0.1)'}
                      strokeWidth={0.8}
                    />
                    <text
                      textAnchor="middle"
                      y={2.5}
                      fill={isRisk ? '#ff8594' : '#a7f3d0'}
                      fontSize="8.5"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {edge.label}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Interactive Nodes */}
            {flowNodes.map((node) => {
              const isRisk = !node.encrypted || !node.consentBound || !node.ntpSynced;
              const isSel = selectedNodeId === node.id;
              const borderCol = isSel
                ? '#ffffff'
                : isRisk
                ? 'rgba(239,35,60,0.65)'
                : 'rgba(16,185,129,0.5)';

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={() => {
                    setSelectedNodeId(node.id);
                    setSelectedEdgeId(null);
                  }}
                  className="cursor-pointer"
                >
                  {isSel && (
                    <rect
                      x={-88}
                      y={-37}
                      width={176}
                      height={74}
                      rx={14}
                      fill="none"
                      stroke={isRisk ? '#ef233c' : '#10b981'}
                      strokeOpacity={0.35}
                      strokeWidth={2}
                    />
                  )}
                  <rect
                    x={-84}
                    y={-33}
                    width={168}
                    height={66}
                    rx={12}
                    fill="#0d0d14"
                    stroke={borderCol}
                    strokeWidth={isSel ? 1.8 : 1.2}
                  />
                  {/* Status dot */}
                  <circle
                    cx={-68}
                    cy={-16}
                    r={3.5}
                    fill={isRisk ? '#ef233c' : '#10b981'}
                  />
                  <text
                    x={-58}
                    y={-12.5}
                    fill="#a1a1aa"
                    fontSize="8"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {node.tier.toUpperCase()}
                  </text>
                  <text
                    x={-68}
                    y={6}
                    fill="#f8fafc"
                    fontSize="11.5"
                    fontWeight="600"
                    fontFamily="Space Grotesk, sans-serif"
                  >
                    {node.label}
                  </text>
                  <text
                    x={-68}
                    y={21}
                    fill="#71717a"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {node.sublabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </SpotlightCard>

        {/* Inspector Panel */}
        <SpotlightCard glowColor="crimson" className="xl:col-span-4 p-6">
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#ef233c]">
            Interactive Node / Edge Control
          </div>
          {selectedNode ? (
            <div className="mt-3 space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-white">{selectedNode.label}</h3>
                <p className="text-xs text-zinc-400">{selectedNode.sublabel}</p>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <div className="flex items-center gap-1 font-mono text-[9.5px] text-zinc-500">
                    <Globe2 className="h-3 w-3" /> Residency
                  </div>
                  <div className="mt-1 font-semibold text-white">{selectedNode.residency}</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <div className="font-mono text-[9.5px] text-zinc-500">Volume</div>
                  <div className="mt-1 font-semibold text-white">{selectedNode.piiCount}</div>
                </div>
              </div>

              <div className="space-y-2">
                {[
                  { key: 'encrypted' as const, label: 'TLS / KMS Encryption', icon: Lock },
                  { key: 'consentBound' as const, label: 'Consent Token Bound', icon: ShieldCheck },
                  { key: 'ntpSynced' as const, label: 'NIC/NPL NTP Synced', icon: Clock },
                ].map((c) => {
                  const ok = selectedNode[c.key];
                  const Icon = c.icon;
                  return (
                    <button
                      key={c.key}
                      onClick={() => toggleFlowNode(selectedNode.id, c.key)}
                      className={clsx(
                        'w-full flex items-center justify-between rounded-xl border px-3.5 py-3 text-xs transition cursor-pointer',
                        ok
                          ? 'border-[#10b981]/35 bg-[#10b981]/[0.08] text-white'
                          : 'border-[#ef233c]/40 bg-[#ef233c]/[0.08] text-white'
                      )}
                    >
                      <span className="flex items-center gap-2 font-medium">
                        <Icon className={clsx('h-3.5 w-3.5', ok ? 'text-[#34d399]' : 'text-[#ff6b7d]')} />
                        {c.label}
                      </span>
                      <span className="font-mono text-[10px] font-bold">
                        {ok ? 'PASS' : 'FIX NOW'}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-zinc-500">
                Click any node or animated connecting flow on the canvas to inspect and enforce controls live.
              </p>
            </div>
          ) : selectedEdge ? (
            <div className="mt-3 space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Data Flow: {selectedEdge.label}
                </h3>
                <p className="font-mono text-[10.5px] text-zinc-400">
                  {selectedEdge.from} → {selectedEdge.to}
                </p>
              </div>
              {selectedEdge.crossBorder && (
                <div className="rounded-xl border border-[#f59e0b]/40 bg-[#f59e0b]/10 p-3 flex items-start gap-2.5 text-xs text-[#fbbf24]">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>Cross-border transfer detected. Verify DPDP Sec 16 notification eligibility &amp; SCCs.</span>
                </div>
              )}
              <div className="space-y-2.5">
                <button
                  onClick={() => toggleFlowEdge(selectedEdge.id, 'encrypted')}
                  className={clsx(
                    'w-full flex items-center justify-between rounded-xl border px-3.5 py-3 text-xs cursor-pointer transition',
                    selectedEdge.encrypted
                      ? 'border-[#10b981]/35 bg-[#10b981]/[0.08]'
                      : 'border-[#ef233c]/40 bg-[#ef233c]/[0.08]'
                  )}
                >
                  <span className="font-medium text-white">In-Transit TLS 1.3 Encryption</span>
                  <span className="font-mono text-[10px] font-bold text-white">
                    {selectedEdge.encrypted ? 'ACTIVE' : 'ENABLE'}
                  </span>
                </button>
                <button
                  onClick={() => toggleFlowEdge(selectedEdge.id, 'consentVerified')}
                  className={clsx(
                    'w-full flex items-center justify-between rounded-xl border px-3.5 py-3 text-xs cursor-pointer transition',
                    selectedEdge.consentVerified
                      ? 'border-[#10b981]/35 bg-[#10b981]/[0.08]'
                      : 'border-[#ef233c]/40 bg-[#ef233c]/[0.08]'
                  )}
                >
                  <span className="font-medium text-white">Purpose Consent Token Gate</span>
                  <span className="font-mono text-[10px] font-bold text-white">
                    {selectedEdge.consentVerified ? 'VERIFIED' : 'ENFORCE'}
                  </span>
                </button>
              </div>
            </div>
          ) : null}
        </SpotlightCard>
      </div>
    </div>
  );
};

