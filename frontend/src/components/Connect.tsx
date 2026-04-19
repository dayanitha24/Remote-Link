import React, { useState, useRef, useEffect, useCallback } from 'react';
import { apiConnect, apiDisconnect } from '../api/client';
import { useWebRTC, PeerRole, Cmd } from '../hooks/useWebRTC';

interface Props { onBack: () => void; }

const S = {
  idle:         { color: 'text-[#5a7080]',  dot: 'bg-[#5a7080]',              label: 'IDLE' },
  connecting:   { color: 'text-[#ffaa00]',  dot: 'bg-[#ffaa00] animate-pulse', label: 'CONNECTING' },
  connected:    { color: 'text-[#00ff88]',  dot: 'bg-[#00ff88]',              label: 'CONNECTED' },
  failed:       { color: 'text-[#ff4455]',  dot: 'bg-[#ff4455]',              label: 'FAILED' },
  disconnected: { color: 'text-[#5a7080]',  dot: 'bg-[#5a7080]',              label: 'DISCONNECTED' },
};

export default function Connect({ onBack }: Props) {
  const [mode,      setMode]      = useState<PeerRole | null>(null);
  const [label,     setLabel]     = useState('');
  const [sessionId, setSessionId] = useState('');
  const [activeId,  setActiveId]  = useState<string | null>(null);
  const [formErr,   setFormErr]   = useState('');
  const [busy,      setBusy]      = useState(false);
  const [full,      setFull]      = useState(false);
  const [copied,    setCopied]    = useState(false);
  // cursor position as % of the VIDEO ELEMENT (not screen) — used for local dot
  const [cur, setCur] = useState<{ x: number; y: number } | null>(null);
  const [clicking,  setClicking]  = useState(false);

  const videoRef   = useRef<HTMLVideoElement>(null);
  const wrapRef    = useRef<HTMLDivElement>(null);
  const rootRef    = useRef<HTMLDivElement>(null);

  const {
    status, dataChannelOpen, remoteStream, logs, peerCount, socketReady, captureDims, agentConnected,
    startAsHost, startAsViewer, sendCmd, stopConnection,
  } = useWebRTC();

  const cfg      = S[status] ?? S.idle;
  const active   = status === 'connecting' || status === 'connected';
  const inSession = (mode === 'host' || mode === 'viewer') && active;

  // Assign stream to video element
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.srcObject = remoteStream ?? null;
    if (remoteStream) v.play().catch(() => {});
  }, [remoteStream]);

  // Focus root so keyboard events fire
  useEffect(() => {
    if (inSession && mode === 'host') rootRef.current?.focus();
  }, [inSession, mode]);

  // ── Session handlers ───────────────────────────────
  async function startHost(e: React.FormEvent) {
    e.preventDefault();
    setFormErr(''); setBusy(true);
    try {
      const { sessionId: sid } = await apiConnect({ targetHost: label, port: 3389 });
      await startAsHost(sid);
      setActiveId(sid); setMode('host');
    } catch (err: any) { setFormErr(err.message ?? 'Failed'); }
    finally { setBusy(false); }
  }

  async function joinViewer(e: React.FormEvent) {
    e.preventDefault();
    setFormErr(''); if (!sessionId.trim()) { setFormErr('Session ID required'); return; }
    setBusy(true);
    try {
      await startAsViewer(sessionId.trim());
      setActiveId(sessionId.trim()); setMode('viewer');
    } catch (err: any) { setFormErr(err.message ?? 'Failed'); }
    finally { setBusy(false); }
  }

  async function disconnect() {
    stopConnection();
    if (activeId && mode === 'host') await apiDisconnect(activeId).catch(() => {});
    setActiveId(null); setMode(null); setCur(null);
  }

  function copy() {
    if (!activeId) return;
    navigator.clipboard.writeText(activeId);
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  }

  // ── Coordinate helpers ────────────────────────────
  // Returns {x,y} as fractions (0-1) of the actual rendered video content
  // (accounting for letterbox bars from object-contain)
  function videoFrac(e: React.MouseEvent): { x: number; y: number } | null {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return null;
    const r          = v.getBoundingClientRect();
    const vidAspect  = v.videoWidth / v.videoHeight;
    const boxAspect  = r.width / r.height;
    let rx = r.left, ry = r.top, rw = r.width, rh = r.height;
    if (vidAspect > boxAspect) {
      rh = rw / vidAspect; ry = r.top + (r.height - rh) / 2;
    } else {
      rw = rh * vidAspect; rx = r.left + (r.width - rw) / 2;
    }
    const x = (e.clientX - rx) / rw;
    const y = (e.clientY - ry) / rh;
    if (x < 0 || x > 1 || y < 0 || y > 1) return null;
    return { x, y };
  }

  // ── Mouse handlers on the video wrapper (host only) ─
  const onMove = useCallback((e: React.MouseEvent) => {
    const f = videoFrac(e); if (!f) return;
    setCur(f);
    sendCmd({ type: 'move', x: f.x, y: f.y });
  }, [sendCmd]);

  const onLeave = useCallback(() => setCur(null), []);

  const onDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const f = videoFrac(e); if (!f) return;
    setClicking(true);
    sendCmd({ type: 'down', x: f.x, y: f.y, btn: e.button });
    setTimeout(() => setClicking(false), 180);
  }, [sendCmd]);

  const onUp = useCallback((e: React.MouseEvent) => {
    const f = videoFrac(e); if (!f) return;
    sendCmd({ type: 'up', x: f.x, y: f.y, btn: e.button });
  }, [sendCmd]);

  const onWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    sendCmd({ type: 'wheel', dx: e.deltaX, dy: e.deltaY });
  }, [sendCmd]);

  const onCtxMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const f = videoFrac(e); if (!f) return;
    sendCmd({ type: 'down', x: f.x, y: f.y, btn: 2 });
  }, [sendCmd]);

  const onKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (!dataChannelOpen || mode !== 'host') return;
    if (e.ctrlKey && ['t','w','n','r'].includes(e.key.toLowerCase())) return;
    if (['F5','F12'].includes(e.key)) return;
    e.preventDefault();
    sendCmd({
      type: 'key', key: e.key, code: e.code,
      ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey,
    });
  }, [dataChannelOpen, mode, sendCmd]);

  // Compute cursor dot position as % inside the video wrapper
  // Pure CSS percentages — no getBoundingClientRect during render
  function cursorPct(): { left: string; top: string } | null {
    if (!cur || !videoRef.current?.videoWidth) return null;
    const v         = videoRef.current;
    const r         = v.getBoundingClientRect();
    const wr        = wrapRef.current?.getBoundingClientRect() ?? r;
    const vidAspect = v.videoWidth / v.videoHeight;
    const boxAspect = r.width / r.height;
    let rx = r.left, ry = r.top, rw = r.width, rh = r.height;
    if (vidAspect > boxAspect) {
      rh = rw / vidAspect; ry = r.top + (r.height - rh) / 2;
    } else {
      rw = rh * vidAspect; rx = r.left + (r.width - rw) / 2;
    }
    const px = ((rx - wr.left) + cur.x * rw);
    const py = ((ry - wr.top)  + cur.y * rh);
    const wd = wr.width  || 1;
    const hd = wr.height || 1;
    return { left: `${(px / wd) * 100}%`, top: `${(py / hd) * 100}%` };
  }

  const dotPos = cur ? cursorPct() : null;

  // ─────────────────────────────────────────────────
  return (
    <div
      ref={rootRef}
      className="min-h-screen bg-[#0a0e1a]"
      tabIndex={-1}
      style={{ outline: 'none' }}
      onKeyDown={onKeyDown}
    >
      {/* ── Header ───────────────────────────────── */}
      <header className="border-b border-[#1e2d45] bg-[#0f1520] px-6 py-3 flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-[#00ff88] animate-pulse" />
          <span className="font-mono font-bold text-[#00ff88]">REMOTE<span className="text-[#00d4ff]">LINK</span></span>
          <span className="font-mono text-xs text-[#3a4a5c]">/ connect</span>
          {activeId && <span className="font-mono text-xs text-[#5a7080] hidden sm:block">· {activeId.slice(0, 8)}…</span>}
        </div>
        <div className="flex items-center gap-2">
          <div className={`w-1.5 h-1.5 rounded-full ${socketReady ? 'bg-[#00ff88]' : 'bg-[#ff4455] animate-pulse'}`} />
          {active && (
            <button onClick={disconnect}
              className="font-mono text-xs py-1 px-3 rounded bg-[#ff4455]/20 border border-[#ff4455]/40 text-[#ff4455] hover:bg-[#ff4455]/30">
              ✕ Disconnect
            </button>
          )}
          <button onClick={onBack} className="btn-secondary text-xs py-1 px-3">← Dashboard</button>
        </div>
      </header>

      {inSession ? (
        /* ══ ACTIVE SESSION ═══════════════════════════ */
        <div className={full ? 'fixed inset-0 z-50 bg-black flex flex-col' : 'p-4 space-y-3'}>

          {/* HOST ─────────────────────────────────── */}
          {mode === 'host' && (
            <>
              {!full && (
                <div className="terminal-card p-3 flex items-center gap-3 flex-wrap text-xs font-mono">
                  <div className={`w-2 h-2 rounded-full ${cfg.dot}`} />
                  <span className={cfg.color}>{cfg.label}</span>
                  {dataChannelOpen && <span className="text-[#00d4ff] border border-[#00d4ff]/30 px-1.5 py-0.5 rounded">CURSOR LIVE</span>}
                  {remoteStream && captureDims.w > 0 && (
                    <span className="text-[#5a7080]">{captureDims.w}×{captureDims.h}</span>
                  )}
                  {agentConnected
                    ? <span className="text-[#00ff88] border border-[#00ff88]/30 px-1.5 py-0.5 rounded ml-auto">⚡ AGENT CONNECTED — FULL CONTROL</span>
                    : <span className="text-[#3a4a5c] ml-auto hidden md:inline">Move mouse over screen · Type to input · <span className="text-[#ffaa00]">Run agent.py for full click control</span></span>
                  }
                  <button onClick={() => setFull(true)}
                    className="px-2 py-0.5 border border-[#2a3d55] text-[#5a7080] rounded hover:text-[#00ff88] hover:border-[#00ff88]">
                    ⛶ Full
                  </button>
                </div>
              )}
              {full && (
                <div className="absolute top-3 right-3 z-10">
                  <button onClick={() => setFull(false)}
                    className="font-mono text-xs px-3 py-1.5 bg-black/80 text-[#ff4455] rounded border border-[#ff4455]/40">
                    ✕ Exit
                  </button>
                </div>
              )}

              {/* Video wrapper */}
              <div
                ref={wrapRef}
                className={`relative bg-black select-none ${
                  full ? 'flex-1' : 'rounded-lg border border-[#1e2d45] overflow-hidden'
                }`}
                style={{ minHeight: full ? undefined : '70vh', cursor: remoteStream ? 'none' : 'default' }}
                onMouseMove={onMove}
                onMouseLeave={onLeave}
                onMouseDown={onDown}
                onMouseUp={onUp}
                onWheel={onWheel}
                onContextMenu={onCtxMenu}
              >
                {/* Waiting placeholder */}
                {!remoteStream && (
                  <div
                    className="absolute inset-0 flex flex-col items-center justify-center bg-[#070b14] z-10"
                    style={{ cursor: 'default' }}
                    onMouseDown={e => e.stopPropagation()}
                    onMouseUp={e => e.stopPropagation()}
                    onMouseMove={e => e.stopPropagation()}
                    onContextMenu={e => e.stopPropagation()}
                  >
                    <div className="w-12 h-12 border-2 border-[#00ff88]/20 border-t-[#00ff88] rounded-full animate-spin mb-4" />
                    <p className="font-mono text-sm text-[#00ff88] font-bold mb-1">Waiting for viewer…</p>
                    <p className="font-mono text-xs text-[#5a7080] mb-4">Share the Session ID below</p>
                    {activeId && (
                      <div className="p-4 bg-[#00ff88]/5 border border-[#00ff88]/20 rounded-lg text-center">
                        <p className="font-mono text-xs text-[#5a7080] mb-2">Session ID</p>
                        <code className="font-mono text-sm text-[#00ff88] select-all">{activeId}</code>
                        <button onClick={copy} className="ml-3 font-mono text-xs text-[#5a7080] hover:text-[#00ff88]">
                          {copied ? '✓' : '⧉'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <video
                  ref={videoRef}
                  autoPlay playsInline muted
                  className="w-full h-full object-contain block"
                  style={{ maxHeight: full ? '100%' : '70vh' }}
                />

                {/* Cursor dot — positioned as % inside wrapper */}
                {dotPos && (
                  <div
                    className="pointer-events-none absolute z-20"
                    style={{
                      left: dotPos.left,
                      top: dotPos.top,
                      width: 18, height: 18,
                      borderRadius: '50%',
                      transform: 'translate(-50%,-50%)',
                      background: clicking ? 'rgba(255,68,85,0.9)' : 'rgba(0,255,136,0.9)',
                      border: '2px solid #fff',
                      boxShadow: clicking
                        ? '0 0 0 2px #ff4455, 0 0 14px #ff4455'
                        : '0 0 0 2px #00ff88, 0 0 10px #00ff88',
                    }}
                  />
                )}

                {/* Live badge */}
                {remoteStream && (
                  <div className="absolute top-2 left-2 flex items-center gap-2 bg-black/70 rounded px-2 py-1 pointer-events-none">
                    <div className="w-2 h-2 rounded-full bg-[#00ff88] animate-pulse" />
                    <span className="font-mono text-xs text-[#00ff88]">LIVE</span>
                    {dataChannelOpen && <span className="font-mono text-xs text-[#00d4ff]">· CURSOR ACTIVE</span>}
                  </div>
                )}
              </div>

              {!full && (
                <div className="terminal-card p-3 h-24 overflow-y-auto">
                  <p className="label-tag mb-1">Log</p>
                  {logs.map((l, i) => <p key={i} className="font-mono text-xs text-[#5a7080]"><span className="text-[#00ff88]">$</span> {l}</p>)}
                </div>
              )}
            </>
          )}

          {/* VIEWER ────────────────────────────────── */}
          {mode === 'viewer' && (
            <div className="flex flex-col items-center justify-center min-h-[75vh] gap-4 p-6">
              <div className="terminal-card p-8 max-w-md w-full text-center space-y-4">
                <div className="w-16 h-16 mx-auto rounded-full border-2 border-[#00ff88]/40 flex items-center justify-center text-3xl">🖥</div>
                <p className="font-mono text-lg font-bold text-[#00ff88]">
                  {status === 'connecting' ? 'WAITING FOR OFFER…' : 'SHARING YOUR SCREEN'}
                </p>
                <p className="font-mono text-xs text-[#5a7080]">
                  {status === 'connecting'
                    ? 'Screen share dialog will appear once the host connects.'
                    : 'Host can see your screen. A glowing dot shows where their cursor is.'}
                </p>
                <div className="flex items-center justify-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${cfg.dot}`} />
                  <span className={`font-mono text-sm font-bold ${cfg.color}`}>{cfg.label}</span>
                </div>
                {agentConnected && (
                  <div className="p-2 bg-[#00ff88]/10 border border-[#00ff88]/30 rounded font-mono text-xs text-[#00ff88]">
                    ⚡ Native agent active — host has full mouse &amp; keyboard control
                  </div>
                )}
                {dataChannelOpen && !agentConnected && (
                  <div className="p-2 bg-[#ffaa00]/10 border border-[#ffaa00]/30 rounded font-mono text-xs text-[#ffaa00]">
                    👁 Host cursor visible · Run agent.py for full click control
                  </div>
                )}
                <button onClick={disconnect}
                  className="w-full btn-primary bg-[#ff4455] hover:bg-[#ff6670] text-white">
                  [ STOP SHARING ]
                </button>
              </div>
              <div className="terminal-card p-4 w-full max-w-md h-40 overflow-y-auto">
                <p className="label-tag mb-1">Log</p>
                {logs.length === 0
                  ? <p className="font-mono text-xs text-[#3a4a5c]">Waiting… <span className="animate-blink">▊</span></p>
                  : logs.map((l, i) => <p key={i} className="font-mono text-xs text-[#5a7080]"><span className="text-[#00ff88]">$</span> {l}</p>)}
              </div>
            </div>
          )}
        </div>

      ) : (
        /* ══ SETUP ════════════════════════════════════ */
        <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
          <div>
            <h2 className="font-mono text-2xl font-bold text-[#c8d8e8]">New <span className="text-[#00ff88]">Connection</span></h2>
            <p className="font-mono text-sm text-[#5a7080] mt-1">
              <span className="text-[#ffaa00]">HOST</span> watches &amp; controls ·
              <span className="text-[#00d4ff] ml-1">VIEWER</span> shares their screen
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-4">

              <div className="terminal-card p-5 space-y-3">
                <div className="flex gap-1.5"><div className="w-2 h-2 rounded-full bg-[#ff4455]"/><div className="w-2 h-2 rounded-full bg-[#ffaa00]"/><div className="w-2 h-2 rounded-full bg-[#00ff88]"/><span className="font-mono text-xs text-[#5a7080] ml-2">host.config</span></div>
                <p className="font-mono text-sm font-bold text-[#c8d8e8]">🎮 Start as Host</p>
                <p className="font-mono text-xs text-[#5a7080]">
                  Watch the viewer's live screen. Your cursor appears as a glowing dot on their display.
                  Type to send keystrokes to their focused input fields.
                </p>
                <form onSubmit={startHost} className="space-y-3">
                  <div>
                    <label className="label-tag block mb-1">Session Label</label>
                    <input value={label} onChange={e => setLabel(e.target.value)}
                      className="input-terminal" placeholder="e.g. my-session" required disabled={active} />
                  </div>
                  <button type="submit" disabled={busy || active} className="w-full btn-primary disabled:opacity-40">
                    {busy ? '⟳ Starting…' : '[ START HOST ]'}
                  </button>
                </form>
              </div>

              <div className="terminal-card p-5 space-y-3">
                <div className="flex gap-1.5"><div className="w-2 h-2 rounded-full bg-[#ff4455]"/><div className="w-2 h-2 rounded-full bg-[#ffaa00]"/><div className="w-2 h-2 rounded-full bg-[#00ff88]"/><span className="font-mono text-xs text-[#5a7080] ml-2">viewer.config</span></div>
                <p className="font-mono text-sm font-bold text-[#c8d8e8]">🖥 Join as Viewer</p>
                <p className="font-mono text-xs text-[#5a7080]">
                  Paste the Session ID. A screen share prompt appears once the host connects.
                </p>
                <form onSubmit={joinViewer} className="space-y-3">
                  <div>
                    <label className="label-tag block mb-1">Session ID</label>
                    <input value={sessionId} onChange={e => setSessionId(e.target.value)}
                      className="input-terminal font-mono text-xs"
                      placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" required disabled={active} />
                  </div>
                  <button type="submit" disabled={busy || active} className="w-full btn-primary disabled:opacity-40">
                    {busy ? '⟳ Joining…' : '[ JOIN AS VIEWER ]'}
                  </button>
                </form>
              </div>

              {formErr && (
                <div className="p-3 bg-[#ff4455]/10 border border-[#ff4455]/30 rounded font-mono text-sm text-[#ff4455]">✗ {formErr}</div>
              )}
            </div>

            <div className="space-y-4">
              <div className="terminal-card p-5">
                <p className="label-tag mb-3">Status</p>
                <div className="flex items-center gap-3 mb-4">
                  <span className={`status-dot ${cfg.dot}`} />
                  <span className={`font-mono text-xl font-bold ${cfg.color}`}>{cfg.label}</span>
                </div>
                {activeId && (
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between"><span className="label-tag">Role</span><span className={`font-mono font-bold uppercase ${mode === 'host' ? 'text-[#ffaa00]' : 'text-[#00d4ff]'}`}>{mode}</span></div>
                    <div className="flex justify-between"><span className="label-tag">Peers</span><span className="font-mono text-[#c8d8e8]">{peerCount}</span></div>
                    <div className="flex justify-between"><span className="label-tag">Channel</span><span className={`font-mono ${dataChannelOpen ? 'text-[#00ff88]' : 'text-[#5a7080]'}`}>{dataChannelOpen ? 'OPEN' : 'CLOSED'}</span></div>
                    {remoteStream && <div className="flex justify-between"><span className="label-tag">Video</span><span className="font-mono text-[#00ff88]">ACTIVE</span></div>}
                  </div>
                )}
                {mode === 'host' && activeId && (
                  <div className="mt-4 p-3 bg-[#00ff88]/5 border border-[#00ff88]/20 rounded">
                    <p className="font-mono text-xs text-[#5a7080] mb-1">Share with viewer:</p>
                    <div className="flex items-center gap-2">
                      <code className="font-mono text-xs text-[#00ff88] break-all flex-1 select-all">{activeId}</code>
                      <button onClick={copy} className="font-mono text-xs px-2 py-1 bg-[#00ff88]/10 border border-[#00ff88]/30 text-[#00ff88] rounded hover:bg-[#00ff88]/20 shrink-0">
                        {copied ? '✓' : 'Copy'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="terminal-card p-4 h-48 overflow-y-auto">
                <p className="label-tag mb-2">Log</p>
                {logs.length === 0
                  ? <p className="font-mono text-xs text-[#3a4a5c]">Awaiting… <span className="animate-blink">▊</span></p>
                  : logs.map((l, i) => <p key={i} className="font-mono text-xs text-[#5a7080]"><span className="text-[#00ff88]">$</span> {l}</p>)}
              </div>

              <div className="terminal-card p-4">
                <p className="label-tag mb-3">How to use</p>
                <ol className="space-y-2">
                  {[
                    ['Host', 'Enter a label → START HOST → copy Session ID'],
                    ['Viewer', 'Paste Session ID → JOIN AS VIEWER'],
                    ['Allow', 'Screen share dialog → pick your screen or window'],
                    ['Watch', 'Host sees live video of viewer\'s screen'],
                    ['Cursor', 'Host moves mouse over video → glowing dot appears on viewer\'s screen'],
                    ['Type', 'Host types → keys sent to focused input on viewer\'s screen'],
                    ['Full control', 'Viewer runs agent.py → host gets real OS mouse clicks'],
                  ].map(([t, d], i) => (
                    <li key={i} className="font-mono text-xs text-[#5a7080] flex gap-2">
                      <span className="text-[#00d4ff] shrink-0">{i + 1}.</span>
                      <span><strong className="text-[#c8d8e8]">{t}</strong> — {d}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </main>
      )}
    </div>
  );
}