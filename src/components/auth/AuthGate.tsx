import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Lock, Mail, Building2, User, ShieldCheck } from 'lucide-react';
import { useGovernance } from '../../store/GovernanceContext';
import { SpotlightCard, PramaanixLogo } from '../ui/TacticalUI';
import clsx from 'clsx';

export const AuthGate: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const { login, register } = useGovernance();
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [orgName, setOrgName] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register({
          organizationName: orgName.trim(),
          fullName: fullName.trim(),
          email: email.trim(),
          password,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#040406] text-[#f2f2f5] relative flex items-center justify-center p-5 overflow-hidden">
      <div className="fixed inset-0 doomsday-grid opacity-70 pointer-events-none" />
      <div className="fixed top-[-200px] left-1/2 -translate-x-1/2 w-[780px] h-[440px] rounded-full bg-[#ef233c]/[0.09] blur-[130px] pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="relative z-10 w-full max-w-md"
      >
        <div className="flex items-center justify-between mb-6">
          <PramaanixLogo />
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-zinc-400 hover:text-white transition cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Showcase
          </button>
        </div>

        <SpotlightCard glowColor="crimson" className="p-7">
          <div className="inline-flex rounded-xl border border-white/10 bg-black/50 p-1 w-full mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={clsx(
                'flex-1 rounded-lg py-2 text-xs font-semibold transition cursor-pointer',
                mode === 'register' ? 'bg-[#ef233c] text-white' : 'text-zinc-400 hover:text-white'
              )}
            >
              Create Workspace
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={clsx(
                'flex-1 rounded-lg py-2 text-xs font-semibold transition cursor-pointer',
                mode === 'login' ? 'bg-[#ef233c] text-white' : 'text-zinc-400 hover:text-white'
              )}
            >
              Sign In
            </button>
          </div>

          <h2 className="font-display text-xl font-bold text-white">
            {mode === 'register' ? 'Initialize Organization Workspace' : 'Access Governance Console'}
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            {mode === 'register'
              ? 'Starts with a clean, empty database workspace. Zero fictional data is pre-loaded.'
              : 'Authenticate with your organization credentials to load live database telemetry.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1.5">
                    Organization Name
                  </label>
                  <div className="relative">
                    <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                    <input
                      required
                      minLength={2}
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="e.g., Acme Payments India Pvt Ltd"
                      className="w-full rounded-xl border border-white/12 bg-black/50 pl-10 pr-3.5 py-2.5 text-xs text-white outline-none focus:border-[#ef233c]/60"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                    <input
                      required
                      minLength={2}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your name"
                      className="w-full rounded-xl border border-white/12 bg-black/50 pl-10 pr-3.5 py-2.5 text-xs text-white outline-none focus:border-[#ef233c]/60"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1.5">
                Work Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full rounded-xl border border-white/12 bg-black/50 pl-10 pr-3.5 py-2.5 text-xs text-white outline-none focus:border-[#ef233c]/60"
                />
              </div>
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                <input
                  required
                  type="password"
                  minLength={mode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'}
                  className="w-full rounded-xl border border-white/12 bg-black/50 pl-10 pr-3.5 py-2.5 text-xs text-white outline-none focus:border-[#ef233c]/60"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-[#ef233c]/45 bg-[#ef233c]/12 px-3.5 py-2.5 text-xs text-[#ff8594]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-sweep w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#ef233c] py-3 text-xs font-semibold text-white hover:bg-[#ff2e47] transition disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Authenticating...' : mode === 'register' ? 'Create Organization & Enter' : 'Sign In to Console'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>

          <div className="mt-5 flex items-start gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-[10.5px] text-zinc-500">
            <ShieldCheck className="h-4 w-4 text-[#10b981] shrink-0 mt-0.5" />
            <span>
              Protected by Argon2id password hashing, HttpOnly JWT sessions, tenant isolation, and
              append-only SHA-256 audit logging.
            </span>
          </div>
        </SpotlightCard>
      </motion.div>
    </div>
  );
};
