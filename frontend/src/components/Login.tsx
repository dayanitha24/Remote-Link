/**
 * components/Login.tsx
 * Authentication screen.
 * Calls POST /api/auth/login and stores JWT on success.
 */

import React, { useState, FormEvent } from 'react';
import { apiLogin } from '../api/client';
import type { User } from '../types';

interface LoginProps {
  onLoginSuccess: (token: string, user: User) => void;
}

// Demo credentials hint (matches backend seed data)
const DEMO = { username: 'admin', password: 'admin123' };

export default function Login({ onLoginSuccess }: LoginProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Show a banner if we were redirected here due to token expiry
  const [sessionExpired] = React.useState(() =>
    !localStorage.getItem('ras_token') && !!sessionStorage.getItem('ras_was_logged_in')
  );
  React.useEffect(() => {
    if (localStorage.getItem('ras_token')) {
      sessionStorage.setItem('ras_was_logged_in', '1');
    } else {
      sessionStorage.removeItem('ras_was_logged_in');
    }
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const { token, user } = await apiLogin({ username, password });
      onLoginSuccess(token, user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  function fillDemo() {
    setUsername(DEMO.username);
    setPassword(DEMO.password);
  }

  return (
    <div className="min-h-screen bg-[#0a0e1a] flex items-center justify-center p-4 animate-fade-in">
      {/* Background grid pattern */}
      <div
        className="fixed inset-0 opacity-5 pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(#00ff88 1px, transparent 1px), linear-gradient(90deg, #00ff88 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      />

      <div className="relative w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-4">
            <div className="w-3 h-3 rounded-full bg-[#00ff88] animate-pulse" />
            <span className="font-mono text-xs text-[#5a7080] uppercase tracking-[0.3em]">
              SYSTEM ONLINE
            </span>
          </div>

          <h1 className="font-mono text-4xl font-bold text-[#00ff88] text-glow">
            REMOTE<span className="text-[#00d4ff]">LINK</span>
          </h1>
          <p className="mt-2 font-mono text-sm text-[#5a7080]">
            Secure Remote Access System v1.0
          </p>
        </div>

        {/* Login card */}
        <div className="terminal-card border-animated p-8 animate-slide-up">
          {/* Terminal window chrome */}
          <div className="flex items-center gap-1.5 mb-6">
            <div className="w-3 h-3 rounded-full bg-[#ff4455]" />
            <div className="w-3 h-3 rounded-full bg-[#ffaa00]" />
            <div className="w-3 h-3 rounded-full bg-[#00ff88]" />
            <span className="ml-3 font-mono text-xs text-[#5a7080]">auth.shell — login</span>
          </div>

          {/* Prompt line */}
          <p className="font-mono text-xs text-[#5a7080] mb-6">
            <span className="text-[#00ff88]">root@rasystem</span>
            <span className="text-[#3a4a5c]">:</span>
            <span className="text-[#00d4ff]">~</span>
            <span className="text-[#3a4a5c]">$</span>
            <span className="ml-2">authenticate --secure</span>
            <span className="ml-1 animate-blink">▊</span>
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Username */}
            <div>
              <label className="label-tag block mb-1.5">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="input-terminal"
                placeholder="enter username"
                required
                autoComplete="username"
              />
            </div>

            {/* Password */}
            <div>
              <label className="label-tag block mb-1.5">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-terminal"
                placeholder="••••••••"
                required
                autoComplete="current-password"
              />
            </div>

            {/* Session expired banner */}
            {sessionExpired && !error && (
              <div className="flex items-center gap-2 p-3 bg-[#ffaa00]/10 border border-[#ffaa00]/30 rounded font-mono text-sm text-[#ffaa00]">
                <span>⚠</span> Your session expired — please log in again
              </div>
            )}

            {/* Error message */}
            {error && (
              <div className="flex items-center gap-2 p-3 bg-[#ff4455]/10 border border-[#ff4455]/30 rounded font-mono text-sm text-[#ff4455]">
                <span>✗</span> {error}
              </div>
            )}

            {/* Submit button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full btn-primary mt-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="w-4 h-4 border-2 border-[#0a0e1a] border-t-transparent rounded-full animate-spin" />
                  Authenticating...
                </span>
              ) : (
                '[ AUTHENTICATE ]'
              )}
            </button>
          </form>

          {/* Demo credentials shortcut */}
          <div className="mt-6 pt-6 border-t border-[#1e2d45]">
            <p className="font-mono text-xs text-[#5a7080] text-center mb-3">
              — Demo Access —
            </p>
            <button
              onClick={fillDemo}
              className="w-full btn-secondary text-xs py-1.5"
            >
              Fill Demo Credentials
            </button>
            <p className="mt-2 font-mono text-xs text-[#3a4a5c] text-center">
              admin / admin123
            </p>
          </div>
        </div>

        {/* Footer */}
        <p className="text-center font-mono text-xs text-[#3a4a5c] mt-6">
          © {new Date().getFullYear()} RemoteLink · All connections encrypted
        </p>
      </div>
    </div>
  );
}
