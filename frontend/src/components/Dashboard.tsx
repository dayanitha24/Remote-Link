/**
 * components/Dashboard.tsx
 * Main dashboard view after login.
 * Fetches session list from GET /api/session and displays stats.
 */

import React, { useEffect, useState } from 'react';
import { apiGetSessions, apiLogout } from '../api/client';
import type { User, Session } from '../types';

interface DashboardProps {
  user: User;
  onLogout: () => void;
  onConnect: () => void;
}

// ─── Sub-components ───────────────────────────────────────

function StatCard({ label, value, accent }: { label: string; value: string | number; accent?: string }) {
  return (
    <div className="terminal-card p-4">
      <p className="label-tag mb-1">{label}</p>
      <p className={`font-mono text-2xl font-bold ${accent ?? 'text-[#00ff88]'}`}>{value}</p>
    </div>
  );
}

function SessionRow({ session }: { session: Session }) {
  const statusColor: Record<string, string> = {
    active: 'bg-[#00ff88]',
    idle: 'bg-[#ffaa00]',
    disconnected: 'bg-[#5a7080]',
  };

  return (
    <tr className="border-t border-[#1e2d45] hover:bg-[#0f1c2a] transition-colors">
      <td className="py-3 px-4 font-mono text-xs text-[#5a7080]">
        {session.id.slice(0, 8)}…
      </td>
      <td className="py-3 px-4 font-mono text-sm text-[#c8d8e8]">
        {session.targetHost}
      </td>
      <td className="py-3 px-4">
        <div className="flex items-center gap-2">
          <span className={`status-dot ${statusColor[session.status] ?? 'bg-gray-500'}`} />
          <span className="font-mono text-xs text-[#c8d8e8] uppercase">{session.status}</span>
        </div>
      </td>
      <td className="py-3 px-4 font-mono text-xs text-[#5a7080]">
        {new Date(session.startedAt).toLocaleString()}
      </td>
      <td className="py-3 px-4 font-mono text-xs text-[#5a7080]">
        {session.endedAt ? new Date(session.endedAt).toLocaleTimeString() : '—'}
      </td>
    </tr>
  );
}

// ─── Dashboard ────────────────────────────────────────────

export default function Dashboard({ user, onLogout, onConnect }: DashboardProps) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Fetch session list on mount
  useEffect(() => {
    apiGetSessions()
      .then(setSessions)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleLogout() {
    await apiLogout().catch(() => {});
    onLogout();
  }

  const activeSessions = sessions.filter((s) => s.status === 'active').length;
  const totalSessions = sessions.length;

  return (
    <div className="min-h-screen bg-[#0a0e1a] animate-fade-in">
      {/* ── Top Nav ── */}
      <header className="border-b border-[#1e2d45] bg-[#0f1520] px-6 py-3 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-[#00ff88] animate-pulse" />
          <span className="font-mono font-bold text-[#00ff88]">REMOTE<span className="text-[#00d4ff]">LINK</span></span>
          <span className="font-mono text-xs text-[#3a4a5c] hidden sm:block">/ dashboard</span>
        </div>

        <div className="flex items-center gap-4">
          {/* User badge */}
          <div className="hidden sm:flex items-center gap-2 terminal-card px-3 py-1">
            <div className="w-2 h-2 rounded-full bg-[#00d4ff]" />
            <span className="font-mono text-xs text-[#c8d8e8]">{user.username}</span>
            <span className="font-mono text-xs text-[#5a7080]">·</span>
            <span className="font-mono text-xs text-[#ffaa00] uppercase">{user.role}</span>
          </div>

          <button onClick={handleLogout} className="btn-secondary text-xs py-1 px-3">
            Logout
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8 animate-slide-up">
        {/* ── Page title ── */}
        <div>
          <h2 className="font-mono text-2xl font-bold text-[#c8d8e8]">
            System <span className="text-[#00ff88]">Dashboard</span>
          </h2>
          <p className="font-mono text-sm text-[#5a7080] mt-1">
            Monitor and manage remote connections
          </p>
        </div>

        {/* ── Stats row ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <StatCard label="Active Sessions" value={activeSessions} accent="text-[#00ff88]" />
          <StatCard label="Total Sessions" value={totalSessions} accent="text-[#00d4ff]" />
          <StatCard label="User Role" value={user.role.toUpperCase()} accent="text-[#ffaa00]" />
          <StatCard label="System Status" value="ONLINE" accent="text-[#00ff88]" />
        </div>

        {/* ── Quick Connect CTA ── */}
        <div className="terminal-card glow-green p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-mono text-lg font-bold text-[#c8d8e8]">
              Start New Connection
            </h3>
            <p className="font-mono text-sm text-[#5a7080] mt-1">
              Establish a secure WebRTC peer-to-peer session
            </p>
          </div>
          <button onClick={onConnect} className="btn-primary whitespace-nowrap">
            + New Session
          </button>
        </div>

        {/* ── Session table ── */}
        <div className="terminal-card overflow-hidden">
          <div className="flex items-center justify-between p-4 border-b border-[#1e2d45]">
            <h3 className="font-mono font-bold text-[#c8d8e8]">Session History</h3>
            <button
              onClick={() => apiGetSessions().then(setSessions)}
              className="font-mono text-xs text-[#5a7080] hover:text-[#00ff88] transition-colors"
            >
              ↻ Refresh
            </button>
          </div>

          {loading ? (
            <div className="p-8 text-center font-mono text-sm text-[#5a7080]">
              Loading sessions…
            </div>
          ) : error ? (
            <div className="p-8 text-center font-mono text-sm text-[#ff4455]">{error}</div>
          ) : sessions.length === 0 ? (
            <div className="p-8 text-center font-mono text-sm text-[#5a7080]">
              No sessions yet. Start your first connection above.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="text-left">
                    {['Session ID', 'Target Host', 'Status', 'Started', 'Ended'].map((h) => (
                      <th key={h} className="py-2 px-4 label-tag font-normal">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <SessionRow key={s.id} session={s} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── AWS Architecture hint ── */}
        <div className="terminal-card p-4 border-dashed">
          <p className="label-tag mb-2">☁ AWS Architecture Map</p>
          <div className="flex flex-wrap gap-2">
            {[
              'CloudFront → Frontend (S3)',
              'ALB → Express (ECS/Fargate)',
              'RDS PostgreSQL',
              'ElastiCache (sessions)',
              'API Gateway + WebSocket',
              'Route 53 (DNS)',
            ].map((item) => (
              <span
                key={item}
                className="font-mono text-xs px-2 py-1 bg-[#070b14] border border-[#1e2d45] rounded text-[#5a7080] hover:border-[#00d4ff] hover:text-[#00d4ff] transition-colors"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
