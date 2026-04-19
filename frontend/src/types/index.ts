// ─── Auth ────────────────────────────────────────────────
export interface User {
  id: string;
  username: string;
  email: string;
  role: 'admin' | 'user';
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface LoginPayload {
  username: string;
  password: string;
}

// ─── Session ─────────────────────────────────────────────
export type SessionStatus = 'active' | 'idle' | 'disconnected';

export interface Session {
  id: string;
  userId: string;
  targetHost: string;
  status: SessionStatus;
  startedAt: string;
  endedAt?: string;
}

// ─── Connection ───────────────────────────────────────────
export interface ConnectPayload {
  targetHost: string;
  port?: number;
}

export interface ConnectResponse {
  sessionId: string;
  signalKey: string;
  message: string;
}

// ─── WebRTC Signaling ─────────────────────────────────────
export interface SignalMessage {
  type: 'offer' | 'answer' | 'ice-candidate' | 'hang-up';
  payload: RTCSessionDescriptionInit | RTCIceCandidateInit | null;
  sessionId: string;
  senderRole?: 'host' | 'viewer';
}

// ─── API Generic ──────────────────────────────────────────
export interface ApiError {
  message: string;
  code?: string;
}
