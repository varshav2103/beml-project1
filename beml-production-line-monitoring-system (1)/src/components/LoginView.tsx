import React, { useState } from 'react';
import { Lock, ShieldCheck, Factory, AlertCircle, Database } from 'lucide-react';
import { api, setAuthToken } from '../api/client';
import type { AuthState } from '../types';

interface LoginViewProps {
  authState: AuthState;
  dbConnected: boolean;
  onAuthenticated: (user: NonNullable<AuthState['user']>) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  authState,
  dbConnected,
  onAuthenticated,
}) => {
  const [username, setUsername] = useState('dgm.production');
  const [fullName, setFullName] = useState('DGM — Production (Mysore Complex)');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isSetup = authState.needsSetup;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isSetup) {
      if (password.length < 6) {
        setError('Please choose a local password with at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Password and confirmation do not match.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await api.setupAdmin({ username, full_name: fullName, password });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to initialize local admin account.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.login({ username, password });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#071124] text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 border border-[#1d3461] bg-[#0c1a36] rounded-lg overflow-hidden shadow-2xl">
        {/* Left Industrial Brief Panel */}
        <div className="lg:col-span-5 bg-[#09152b] p-8 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#1d3461]">
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded bg-[#1d4ed8] flex items-center justify-center text-white font-bold">
                <Factory className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-sky-300 font-medium">BEML Limited</p>
                <p className="text-sm font-semibold text-white">Mysore Complex — SBU Mining-MC</p>
              </div>
            </div>

            <h1 className="text-2xl font-bold text-white leading-tight mb-3">
              BEML Production Line Monitoring System
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed mb-6">
              Offline shopfloor monitoring console for daily production targets, shortfall root-cause
              analysis, machine downtime, quality rejections, and Roll Out Plan (PPP /GC-110)
              tracking.
            </p>

            <div className="space-y-3 border-t border-[#1a2f57] pt-5 text-xs text-slate-300">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Deployment Mode</span>
                <span className="font-medium text-white">Local Offline Server</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Database Connection</span>
                <span className={dbConnected ? 'text-emerald-400 font-medium' : 'text-rose-400 font-medium'}>
                  {dbConnected ? 'Connected (Local SQL)' : 'Disconnected'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Reference Plan</span>
                <span className="font-mono-num text-white">PPP /GC-110 (FY 2026-27)</span>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-[#1a2f57] flex items-center gap-2 text-xs text-slate-400">
            <Database className="w-4 h-4 text-sky-400 shrink-0" />
            <span>All records persist locally with zero cloud or external API dependency.</span>
          </div>
        </div>

        {/* Right Access Form */}
        <div className="lg:col-span-7 p-8 bg-white text-slate-900">
          <div className="mb-6">
            <div className="flex items-center gap-2 text-xs font-medium text-[#1e3a8a] mb-1">
              {isSetup ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              <span>{isSetup ? 'First-Run Local Console Setup' : 'Local Console Access'}</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              {isSetup ? 'Initialize Local Administrator Credentials' : 'Sign In to Production Console'}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {isSetup
                ? 'Set your local plant administrator password once to secure production logs, shortfall records, and database backups.'
                : authState.envPasscodeConfigured
                ? 'Enter the configured local administrator passcode to access the dashboard.'
                : 'Enter your local workstation credentials to open the BEML dashboard.'}
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Operator / Administrator ID
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                placeholder="dgm.production"
              />
            </div>

            {isSetup && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full Name & Designation
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                  placeholder="DGM — Production (Mysore Complex)"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {isSetup ? 'Create Local Password (min. 6 characters)' : 'Local Access Password'}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={isSetup ? 6 : 1}
                className="w-full px-3.5 py-2.5 rounded border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                placeholder="Enter password"
              />
            </div>

            {isSetup && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Confirm Local Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                  className="w-full px-3.5 py-2.5 rounded border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                  placeholder="Re-enter password"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !dbConnected}
              className="w-full mt-2 py-2.5 px-4 rounded bg-[#0c234d] hover:bg-[#13326b] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {submitting
                ? 'Authenticating...'
                : isSetup
                ? 'Save Local Credentials & Open Dashboard'
                : 'Open Production Dashboard'}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-200 text-xs text-slate-500">
            Single-workstation local access architecture with salted server-side password hashing
            and extensible role permissions.
          </div>
        </div>
      </div>
    </div>
  );
};
