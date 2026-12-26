import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useSpring } from 'framer-motion';
import { CheckCircle2, AlertTriangle, ShieldAlert, Info, X } from 'lucide-react';
import clsx from 'clsx';
import type { Severity, ToastItem } from '../../types/governance';

/* Crisp original PRAMAANIX geometric monogram shield mark */
export const PramaanixLogo: React.FC<{ className?: string; showWordmark?: boolean }> = ({
  className,
  showWordmark = true,
}) => (
  <div className={clsx('flex items-center gap-2.5 select-none', className)}>
    <div className="relative flex h-8 w-8 items-center justify-center">
      <div className="absolute inset-0 rounded-lg bg-[#ef233c]/15 blur-md" />
      <svg viewBox="0 0 36 36" className="relative h-8 w-8" fill="none">
        <path
          d="M18 2L32 9.5V22.5L18 34L4 22.5V9.5L18 2Z"
          fill="#0d0d13"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1.4"
        />
        <path
          d="M18 6.5L27.5 11.7V20.8L18 29L8.5 20.8V11.7L18 6.5Z"
          stroke="#ef233c"
          strokeWidth="1.3"
          strokeOpacity="0.85"
        />
        <path d="M13 23V12H19A4 4 0 0 1 19 20H13" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="square" />
        <path d="M20 23l2 2 4-5" stroke="#ef233c" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </div>
    {showWordmark && (
      <div className="leading-none">
        <div className="font-display text-[15px] font-bold tracking-[0.14em] text-white flex items-center gap-1.5">
          PRAMAANIX
        </div>
        <div className="font-mono text-[9px] uppercase tracking-[0.22em] text-zinc-500 mt-0.5">
          Privacy. Compliance. Proven.
        </div>
      </div>
    )}
  </div>
);

/* Tactile pointer-reactive obsidian spotlight card */
interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  glowColor?: 'crimson' | 'emerald' | 'amber' | 'silver';
  active?: boolean;
  interactive?: boolean;
}

export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className,
  glowColor = 'crimson',
  active = false,
  interactive = true,
  ...props
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState({ x: 50, y: 50, hovering: false });

  const rgbMap = {
    crimson: '239, 35, 60',
    emerald: '16, 185, 129',
    amber: '245, 158, 11',
    silver: '226, 232, 240',
  };

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!interactive || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    setCoords({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
      hovering: true,
    });
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={() => setCoords((c) => ({ ...c, hovering: false }))}
      className={clsx(
        'relative rounded-2xl overflow-hidden transition-all duration-300',
        active ? 'carbon-plate carbon-plate-active' : 'carbon-plate',
        interactive && 'hover:border-white/20 hover:-translate-y-0.5',
        className
      )}
      {...props}
    >
      {/* Dynamic pointer spotlight */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: coords.hovering ? 1 : 0,
          background: `radial-gradient(420px circle at ${coords.x}% ${coords.y}%, rgba(${rgbMap[glowColor]}, 0.14), transparent 58%)`,
        }}
      />
      {/* Top hairline specular edge */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
};

/* Smooth animated numeric readout */
export const AnimatedNumber: React.FC<{
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  className?: string;
}> = ({ value, prefix = '', suffix = '', decimals = 0, className }) => {
  const spring = useSpring(value, { stiffness: 75, damping: 20, mass: 0.6 });
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    spring.set(value);
  }, [value, spring]);

  useEffect(() => {
    const unsub = spring.on('change', (latest) => setDisplay(latest));
    return () => unsub();
  }, [spring]);

  return (
    <span className={clsx('tabular-nums', className)}>
      {prefix}
      {display.toFixed(decimals)}
      {suffix}
    </span>
  );
};

/* DEFCON Readiness Pill */
export const DefconBadge: React.FC<{
  level: 1 | 2 | 3 | 4 | 5 | null;
  label: string;
  tone: 'crimson' | 'amber' | 'emerald' | 'neutral';
  compact?: boolean;
}> = ({ level, label, tone, compact = false }) => {
  const styleMap = {
    crimson: 'border-[#ef233c]/45 bg-[#ef233c]/12 text-[#ff6b7d]',
    amber: 'border-[#f59e0b]/45 bg-[#f59e0b]/12 text-[#fbbf24]',
    emerald: 'border-[#10b981]/45 bg-[#10b981]/12 text-[#34d399]',
    neutral: 'border-white/15 bg-white/[0.04] text-zinc-400',
  };
  const dotMap = {
    crimson: 'bg-[#ef233c]',
    amber: 'bg-[#f59e0b]',
    emerald: 'bg-[#10b981]',
    neutral: 'bg-zinc-500',
  };

  return (
    <div
      className={clsx(
        'inline-flex items-center gap-2 rounded-full border font-mono uppercase tracking-[0.14em]',
        compact ? 'px-2.5 py-1 text-[10px]' : 'px-3 py-1.5 text-[11px]',
        styleMap[tone]
      )}
    >
      <span className="relative flex h-2 w-2">
        {tone !== 'neutral' && (
          <span className={clsx('absolute inline-flex h-full w-full rounded-full animate-threat-ping', dotMap[tone])} />
        )}
        <span className={clsx('relative inline-flex h-2 w-2 rounded-full', dotMap[tone])} />
      </span>
      <span className="font-semibold">{level ? `DEFCON ${level}` : 'STANDBY'}</span>
      {!compact && <span className="text-white/40">|</span>}
      {!compact && <span className="text-zinc-200">{label}</span>}
    </div>
  );
};

export const SeverityPill: React.FC<{ severity: Severity }> = ({ severity }) => {
  const styles: Record<Severity, string> = {
    critical: 'bg-[#ef233c]/15 text-[#ff5c70] border-[#ef233c]/35',
    high: 'bg-[#f59e0b]/15 text-[#fbbf24] border-[#f59e0b]/35',
    medium: 'bg-zinc-500/15 text-zinc-300 border-white/15',
    low: 'bg-[#10b981]/15 text-[#34d399] border-[#10b981]/30',
  };
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider',
        styles[severity]
      )}
    >
      <span
        className={clsx(
          'h-1.5 w-1.5 rounded-full',
          severity === 'critical'
            ? 'bg-[#ef233c]'
            : severity === 'high'
            ? 'bg-[#f59e0b]'
            : severity === 'low'
            ? 'bg-[#10b981]'
            : 'bg-zinc-400'
        )}
      />
      {severity}
    </span>
  );
};

/* Tactical Slide-Over Inspection Drawer */
export const SlideDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, children }) => (
  <AnimatePresence>
    {open && (
      <>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm no-print"
        />
        <motion.aside
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-xl border-l border-white/12 bg-[#09090d] shadow-2xl flex flex-col no-print"
        >
          <div className="flex items-start justify-between border-b border-white/10 px-6 py-5">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#ef233c]">
                Inspection Panel
              </div>
              <h3 className="mt-1 font-display text-lg font-semibold text-white">{title}</h3>
              {subtitle && <p className="mt-0.5 text-xs text-zinc-400">{subtitle}</p>}
            </div>
            <button
              onClick={onClose}
              className="rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-400 transition hover:border-white/25 hover:text-white cursor-pointer"
              aria-label="Close panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        </motion.aside>
      </>
    )}
  </AnimatePresence>
);

/* Toast notification stack */
export const ToastViewport: React.FC<{
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => (
  <div className="fixed bottom-5 right-5 z-[70] flex flex-col gap-2.5 w-[340px] max-w-[calc(100vw-2rem)] no-print">
    <AnimatePresence>
      {toasts.map((t) => {
        const icon =
          t.tone === 'emerald' ? (
            <CheckCircle2 className="h-4 w-4 text-[#10b981] shrink-0" />
          ) : t.tone === 'crimson' ? (
            <ShieldAlert className="h-4 w-4 text-[#ef233c] shrink-0" />
          ) : t.tone === 'amber' ? (
            <AlertTriangle className="h-4 w-4 text-[#f59e0b] shrink-0" />
          ) : (
            <Info className="h-4 w-4 text-zinc-300 shrink-0" />
          );
        const border =
          t.tone === 'emerald'
            ? 'border-[#10b981]/35'
            : t.tone === 'crimson'
            ? 'border-[#ef233c]/40'
            : t.tone === 'amber'
            ? 'border-[#f59e0b]/40'
            : 'border-white/15';
        return (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className={clsx(
              'flex items-start gap-3 rounded-xl border bg-[#0c0c12]/95 px-4 py-3 backdrop-blur-md shadow-2xl',
              border
            )}
          >
            <div className="mt-0.5">{icon}</div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-white">{t.title}</div>
              <div className="mt-0.5 text-[11px] text-zinc-400 leading-snug">{t.message}</div>
            </div>
            <button
              onClick={() => onDismiss(t.id)}
              className="text-zinc-500 hover:text-white transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        );
      })}
    </AnimatePresence>
  </div>
);

/* Radial Readiness Gauge SVG */
export const ReadinessDial: React.FC<{
  score: number | null;
  size?: number;
  stroke?: number;
  label?: string;
  sublabel?: string;
}> = ({ score, size = 180, stroke = 11, label = 'Readiness', sublabel }) => {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const safeScore = score ?? 0;
  const offset = circ * (1 - safeScore / 100);
  const color = score === null ? '#52525b' : score >= 80 ? '#10b981' : score >= 62 ? '#f59e0b' : '#ef233c';

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={stroke}
        />
        {/* Outer tick ring */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r - 12}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={1}
          strokeDasharray="2 7"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          style={{ filter: score !== null ? `drop-shadow(0 0 10px ${color}80)` : 'none' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-400">
          {label}
        </span>
        <span className="font-display text-4xl font-bold text-white leading-none mt-1 tabular-nums">
          {score === null ? '—' : <AnimatedNumber value={score} suffix="%" />}
        </span>
        {sublabel && (
          <span className="font-mono text-[10px] mt-1.5" style={{ color }}>
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
};
