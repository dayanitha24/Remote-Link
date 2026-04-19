import { useRef, useState, useCallback, useEffect } from 'react';
import { io, Socket } from 'socket.io-client';
import type { SignalMessage } from '../types';

const ICE = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export type RTCStatus = 'idle' | 'connecting' | 'connected' | 'failed' | 'disconnected';
export type PeerRole  = 'host' | 'viewer';

export interface Cmd {
  type: 'move' | 'down' | 'up' | 'wheel' | 'key' | 'ping';
  // all coords are 0-1 fraction of the SHARED SCREEN dimensions (videoWidth x videoHeight)
  x?: number;
  y?: number;
  btn?: number;
  dx?: number;
  dy?: number;
  key?: string;
  code?: string;
  ctrl?: boolean;
  alt?: boolean;
  shift?: boolean;
}

// ── Viewer-side: inject a real cursor overlay using screen coords ──────────
let _dot: HTMLDivElement | null = null;

function ensureDot(): HTMLDivElement {
  if (_dot && _dot.isConnected) return _dot;
  const d = document.createElement('div');
  d.style.cssText = [
    'position:fixed',
    'z-index:2147483647',
    'width:18px',
    'height:18px',
    'border-radius:50%',
    'background:rgba(0,255,136,0.9)',
    'border:2px solid #fff',
    'box-shadow:0 0 0 2px #00ff88,0 0 10px #00ff88',
    'pointer-events:none',
    'transform:translate(-50%,-50%)',
    'transition:left 40ms linear,top 40ms linear',
  ].join(';');
  document.documentElement.appendChild(d);
  _dot = d;
  return d;
}

function removeDot() {
  _dot?.remove();
  _dot = null;
}

// Map 0-1 fraction of the captured screen to viewport pixels.
// The viewer may be sharing their whole screen (screen.width x screen.height)
// or just a tab (window.innerWidth x window.innerHeight).
// We receive videoWidth/videoHeight from the host so we know the capture size.
let _captureW = 0;
let _captureH = 0;

function placeDot(x: number, y: number, click: boolean) {
  const d = ensureDot();
  // Convert fraction → actual screen pixels → viewport pixels
  // If capture was full screen, screen.width applies; if a tab, it's innerWidth.
  // We stored the capture dimensions; use them to map to CSS pixels.
  const cw = _captureW || screen.width;
  const ch = _captureH || screen.height;
  // The RemoteLink tab may not cover the whole screen.
  // screenX/screenY give the tab's top-left on screen.
  const tabLeft = window.screenX;
  const tabTop  = window.screenY + (window.outerHeight - window.innerHeight); // account for chrome
  const screenPx = x * cw;
  const screenPy = y * ch;
  // Convert to viewport coords
  const vx = screenPx - tabLeft;
  const vy = screenPy - tabTop;
  d.style.left = `${vx}px`;
  d.style.top  = `${vy}px`;
  d.style.display = 'block';
  if (click) {
    d.style.background = 'rgba(255,68,85,0.95)';
    d.style.boxShadow  = '0 0 0 2px #ff4455,0 0 16px #ff4455';
    setTimeout(() => {
      if (_dot) {
        _dot.style.background = 'rgba(0,255,136,0.9)';
        _dot.style.boxShadow  = '0 0 0 2px #00ff88,0 0 10px #00ff88';
      }
    }, 180);
  }
}

function runCmd(cmd: Cmd, captureW: number, captureH: number) {
  _captureW = captureW;
  _captureH = captureH;

  if (cmd.type === 'move') {
    placeDot(cmd.x ?? 0, cmd.y ?? 0, false);
    return;
  }
  if (cmd.type === 'down' || cmd.type === 'up') {
    placeDot(cmd.x ?? 0, cmd.y ?? 0, cmd.type === 'down');
    return;
  }
  if (cmd.type === 'wheel') {
    window.scrollBy(cmd.dx ?? 0, cmd.dy ?? 0);
    return;
  }
  if (cmd.type === 'key') {
    const el = document.activeElement as HTMLInputElement | null;
    if (cmd.key && cmd.key.length === 1 && !cmd.ctrl && !cmd.alt) {
      // printable char → insert into focused input/textarea
      if (el && ('value' in el)) {
        const s = el.selectionStart ?? el.value.length;
        const e = el.selectionEnd   ?? el.value.length;
        el.value = el.value.slice(0, s) + cmd.key + el.value.slice(e);
        el.selectionStart = el.selectionEnd = s + 1;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    } else {
      (el ?? document.body).dispatchEvent(new KeyboardEvent('keydown', {
        bubbles: true, cancelable: true,
        key: cmd.key ?? '', code: cmd.code ?? '',
        ctrlKey: !!cmd.ctrl, altKey: !!cmd.alt, shiftKey: !!cmd.shift,
      }));
    }
  }
}

// ═══════════════════════════════════════════════════════════
export function useWebRTC() {
  const [status,          setStatus]          = useState<RTCStatus>('idle');
  const [dataChannelOpen, setDataChannelOpen] = useState(false);
  const [remoteStream,    setRemoteStream]    = useState<MediaStream | null>(null);
  const [logs,            setLogs]            = useState<string[]>([]);
  const [peerCount,       setPeerCount]       = useState(0);
  const [socketReady,     setSocketReady]     = useState(false);
  const [agentConnected,  setAgentConnected]  = useState(false);
  // capture dimensions so host can send them with each command
  const [captureDims, setCaptureDims]         = useState({ w: 0, h: 0 });

  const pcRef          = useRef<RTCPeerConnection | null>(null);
  const socketRef      = useRef<Socket | null>(null);
  const channelRef     = useRef<RTCDataChannel | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const sessionIdRef   = useRef<string | null>(null);
  const roleRef        = useRef<PeerRole | null>(null);
  const stopRef        = useRef<() => void>(() => {});

  const log = useCallback((msg: string) => {
    setLogs(p => [...p.slice(-99), `${new Date().toLocaleTimeString()} ${msg}`]);
  }, []);

  // ── Socket ──────────────────────────────────────────
  useEffect(() => {
    const socket = io('/', { path: '/socket.io', transports: ['websocket'] });
    socketRef.current = socket;
    socket.on('connect',    () => { log('Socket ✓'); setSocketReady(true); });
    socket.on('disconnect', () => setSocketReady(false));

    socket.on('peer-joined', ({ peerRole }: { peerId: string; peerRole: string }) => {
      log(`Peer joined [${peerRole}]`);
      setPeerCount(c => c + 1);
      if (peerRole === 'agent') { setAgentConnected(true); log('Native agent connected ✓ — full control active'); }
      if (roleRef.current === 'host' && peerRole === 'viewer') doOffer(socket);
    });

    socket.on('peer-left', ({ peerId }: { peerId: string }) => {
      log('Peer left');
      setPeerCount(c => Math.max(0, c - 1));
      // We don't know which peer left by ID here, but if agent leaves reset flag
      // (conservative: just let it timeout — not worth tracking)
    });
    socket.on('viewer-ready', () => { if (roleRef.current === 'host') doOffer(socket); });

    socket.on('signal', async (msg: SignalMessage & { senderRole?: string }) => {
      const pc = pcRef.current;
      if (!pc) return;
      try {
        if (msg.type === 'offer' && roleRef.current === 'viewer') {
          log('Offer received — prompting screen share…');
          await pc.setRemoteDescription(msg.payload as RTCSessionDescriptionInit);

          let stream: MediaStream;
          try {
            stream = await (navigator.mediaDevices as any).getDisplayMedia({
              video: { frameRate: { ideal: 30, max: 60 }, cursor: 'always' },
              audio: false,
            });
          } catch {
            log('Screen share denied');
            setStatus('failed');
            return;
          }

          localStreamRef.current = stream;
          const vt = stream.getVideoTracks()[0];
          const { width = 1920, height = 1080 } = vt.getSettings();
          log(`Screen capture active (${width}×${height}) ✓`);

          stream.getTracks().forEach(t => pc.addTrack(t, stream));
          vt.onended = () => { log('Screen share ended'); stopRef.current(); };

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('signal', {
            type: 'answer', payload: answer,
            sessionId: sessionIdRef.current, senderRole: 'viewer',
            // send capture dims so host knows the real resolution
            captureW: width, captureH: height,
          });
          log('Answer sent ✓');

        } else if (msg.type === 'answer' && roleRef.current === 'host') {
          log('Answer received ✓');
          // Store capture dims from viewer's answer
          const m = msg as any;
          if (m.captureW) setCaptureDims({ w: m.captureW, h: m.captureH });
          if (pc.signalingState === 'have-local-offer')
            await pc.setRemoteDescription(msg.payload as RTCSessionDescriptionInit);

        } else if (msg.type === 'ice-candidate' && msg.payload) {
          await pc.addIceCandidate(msg.payload as RTCIceCandidateInit).catch(() => {});
        }
      } catch (err) { log(`Signal error: ${err}`); }
    });

    return () => { socket.disconnect(); socketRef.current = null; };
  }, [log]);

  // ── buildPC ─────────────────────────────────────────
  function buildPC(): RTCPeerConnection {
    const socket = socketRef.current!;
    const pc = new RTCPeerConnection(ICE);

    pc.onicecandidate = ({ candidate }) => {
      if (candidate)
        socket.emit('signal', {
          type: 'ice-candidate', payload: candidate.toJSON(),
          sessionId: sessionIdRef.current, senderRole: roleRef.current,
        });
    };

    pc.oniceconnectionstatechange = () => {
      log(`ICE: ${pc.iceConnectionState}`);
      if (pc.iceConnectionState === 'failed') pc.restartIce();
    };

    pc.onconnectionstatechange = () => {
      log(`Peer: ${pc.connectionState}`);
      if (pc.connectionState === 'connected')    setStatus('connected');
      if (pc.connectionState === 'failed')       setStatus('failed');
      if (pc.connectionState === 'disconnected') setStatus('disconnected');
    };

    pc.ontrack = (ev) => {
      log(`Track: ${ev.track.kind} ✓`);
      if (ev.track.kind === 'video')
        setRemoteStream(ev.streams?.[0] ?? new MediaStream([ev.track]));
    };

    pc.ondatachannel = (ev) => {
      const ch = ev.channel;
      channelRef.current = ch;
      ch.onopen  = () => { setDataChannelOpen(true);  log('Control channel OPEN ✓'); };
      ch.onclose = () => { setDataChannelOpen(false); log('Control channel closed'); };
      ch.onmessage = (e) => {
        try {
          const { cmd, cw, ch: ch2 }: { cmd: Cmd; cw: number; ch: number } = JSON.parse(e.data);
          // Execute locally (cursor overlay, keyboard into focused input)
          runCmd(cmd, cw, ch2);
          // Also relay to native agent (Python) if one is connected
          socketRef.current?.emit('agent-cmd', {
            sessionId: sessionIdRef.current,
            cmd, cw, ch: ch2,
          });
        } catch { /* ignore */ }
      };
    };

    return pc;
  }

  // ── doOffer ─────────────────────────────────────────
  async function doOffer(socket: Socket) {
    const pc  = pcRef.current;
    const sid = sessionIdRef.current;
    if (!pc || !sid || pc.signalingState !== 'stable') return;
    log('Creating offer…');
    pc.addTransceiver('video', { direction: 'recvonly' });
    const ch = pc.createDataChannel('ctrl', { ordered: true });
    channelRef.current = ch;
    ch.onopen  = () => { setDataChannelOpen(true);  log('Control channel OPEN ✓'); };
    ch.onclose = () => { setDataChannelOpen(false); };
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit('signal', { type: 'offer', payload: offer, sessionId: sid, senderRole: 'host' });
    log('Offer sent');
  }

  // ── stopConnection ───────────────────────────────────
  const stopConnection = useCallback(() => {
    removeDot();
    localStreamRef.current?.getTracks().forEach(t => t.stop());
    localStreamRef.current = null;
    channelRef.current?.close();
    pcRef.current?.close();
    pcRef.current = channelRef.current = sessionIdRef.current = roleRef.current = null;
    setRemoteStream(null);
    setDataChannelOpen(false);
    setStatus('disconnected');
    setPeerCount(0);
    setCaptureDims({ w: 0, h: 0 });
    log('Session ended');
  }, [log]);

  useEffect(() => { stopRef.current = stopConnection; }, [stopConnection]);

  // ── startAsHost ──────────────────────────────────────
  const startAsHost = useCallback(async (sessionId: string) => {
    setStatus('connecting'); setLogs([]); setPeerCount(0);
    log('Starting as HOST…');
    sessionIdRef.current = sessionId;
    roleRef.current      = 'host';
    pcRef.current        = buildPC();
    socketRef.current!.emit('join-session', { sessionId, role: 'host' });
    log('Waiting for viewer…');
    return true;
  }, [log]);

  // ── startAsViewer ────────────────────────────────────
  const startAsViewer = useCallback(async (sessionId: string) => {
    setStatus('connecting'); setLogs([]); setPeerCount(0);
    log('Joining as viewer…');
    sessionIdRef.current = sessionId;
    roleRef.current      = 'viewer';
    pcRef.current        = buildPC();
    const socket = socketRef.current!;
    socket.emit('join-session', { sessionId, role: 'viewer' });
    setTimeout(() => { socket.emit('viewer-ready', { sessionId }); log('Notified host…'); }, 300);
    return true;
  }, [log]);

  // ── sendCmd ──────────────────────────────────────────
  const sendCmd = useCallback((cmd: Cmd) => {
    if (channelRef.current?.readyState === 'open')
      channelRef.current.send(JSON.stringify({
        cmd,
        cw: captureDims.w,
        ch: captureDims.h,
      }));
  }, [captureDims]);

  return {
    status, dataChannelOpen, remoteStream, logs, peerCount, socketReady, captureDims, agentConnected,
    startAsHost, startAsViewer, sendCmd, stopConnection,
  };
}
