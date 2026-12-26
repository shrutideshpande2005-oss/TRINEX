import React, { useState } from 'react';
import { Send, Sparkles, ArrowRight, Terminal } from 'lucide-react';
import { useGovernance } from '../../store/GovernanceContext';
import { api } from '../../services/api';
import type { ConsoleView } from '../../types/governance';
import { SpotlightCard } from '../ui/TacticalUI';
import clsx from 'clsx';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  title?: string;
  body: string;
  bullets?: string[];
  action?: { label: string; view: ConsoleView };
}

const PROMPTS = [
  'What is my highest modeled penalty exposure right now?',
  'Show Claim vs Proof contradictions',
  'Show all CERT-In 2022 readiness gaps',
  'Which vendors lack signed DPAs or 6h SLAs?',
];

export const CopilotView: React.FC<{ onNavigate: (v: ConsoleView) => void }> = ({ onNavigate }) => {
  const { metrics, organization } = useGovernance();
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'init',
      role: 'assistant',
      title: `Pramaanix Oracle // ${organization?.name || 'Workspace'} Connected`,
      body: metrics.hasData
        ? `Connected to live database telemetry: ${metrics.assetCount} asset(s), ${metrics.vendorCount} processor(s), ${metrics.openDrifts} open drift alert(s), and ${metrics.claimProofSummary.contradicted || 0} Claim vs Proof contradiction(s).`
        : 'Connected to your clean database workspace. Add assets, vendors, or Claim vs Proof evidence to unlock live gap analysis.',
      bullets: [
        'Every answer queries real backend state via /api/v1/oracle/query.',
        'Readiness scores are internal assessment metrics, not legal certification.',
      ],
      action: { label: 'Open Executive Overview', view: 'overview' },
    },
  ]);

  const handleSend = async (text?: string) => {
    const q = (text ?? input).trim();
    if (!q || busy) return;
    if (!text) setInput('');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', body: q }]);
    setBusy(true);
    try {
      const res = await api.queryOracle(q);
      const d = res.data;
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          title: d.title,
          body: d.body,
          bullets: d.bullets,
          action: d.actionLabel && d.actionView ? { label: d.actionLabel, view: d.actionView as ConsoleView } : undefined,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          title: 'Oracle Query Failed',
          body: err instanceof Error ? err.message : 'Unable to reach backend Oracle endpoint.',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <SpotlightCard interactive={false} className="xl:col-span-8 flex flex-col h-[600px]">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ef233c]/15 border border-[#ef233c]/40">
              <Sparkles className="h-4 w-4 text-[#ef233c]" />
            </div>
            <div>
              <div className="font-display text-sm font-semibold text-white">Pramaanix Oracle</div>
              <div className="font-mono text-[9.5px] text-[#34d399]">● LIVE DATABASE REASONING API</div>
            </div>
          </div>
          <Terminal className="h-4 w-4 text-zinc-500" />
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m) => (
            <div key={m.id} className={clsx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
              <div
                className={clsx(
                  'max-w-[88%] rounded-2xl border p-4 text-xs leading-relaxed',
                  m.role === 'user' ? 'border-white/15 bg-white/[0.08] text-white' : 'border-white/[0.09] bg-[#060609] text-zinc-200'
                )}
              >
                {m.title && (
                  <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#ff6b7d] font-semibold mb-1.5">
                    {m.title}
                  </div>
                )}
                <p>{m.body}</p>
                {m.bullets && (
                  <ul className="mt-2.5 space-y-1 font-mono text-[11px] text-zinc-400">
                    {m.bullets.map((b, i) => (
                      <li key={i}>› {b}</li>
                    ))}
                  </ul>
                )}
                {m.action && (
                  <button
                    onClick={() => onNavigate(m.action!.view)}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-white hover:border-[#ef233c]/50 transition cursor-pointer"
                  >
                    {m.action.label} <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="border-t border-white/[0.08] p-4 flex gap-2.5"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Oracle about your DPDP gaps, Claim vs Proof contradictions, vendors, or CERT-In..."
            className="flex-1 rounded-xl border border-white/12 bg-[#040406] px-4 py-2.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#ef233c]/60"
          />
          <button
            type="submit"
            disabled={busy}
            className="btn-sweep inline-flex items-center gap-2 rounded-xl bg-[#ef233c] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#ff2e47] transition disabled:opacity-50 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            {busy ? '...' : 'Ask'}
          </button>
        </form>
      </SpotlightCard>

      <SpotlightCard glowColor="crimson" className="xl:col-span-4 p-6 h-fit">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#ef233c]">Quick Prompts</div>
        <h3 className="mt-1 font-display text-base font-semibold text-white">Run Live Diagnostics</h3>
        <div className="mt-4 space-y-2.5">
          {PROMPTS.map((p) => (
            <button
              key={p}
              onClick={() => handleSend(p)}
              className="w-full text-left rounded-xl border border-white/[0.09] bg-white/[0.025] p-3.5 text-xs text-zinc-200 hover:border-[#ef233c]/45 hover:bg-[#ef233c]/[0.07] transition cursor-pointer"
            >
              “{p}”
            </button>
          ))}
        </div>
      </SpotlightCard>
    </div>
  );
};
