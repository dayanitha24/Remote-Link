/**
 * mockDb.ts — in-memory store.
 * Uses bcrypt.hashSync so users are available synchronously on first request.
 * In production: swap for PostgreSQL via Prisma.
 * AWS equivalent: Amazon RDS PostgreSQL (Multi-AZ).
 */

import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

export interface User {
  id: string;
  username: string;
  email: string;
  passwordHash: string;
  role: 'admin' | 'user';
  createdAt: string;
}

export interface Session {
  id: string;
  userId: string;
  targetHost: string;
  port: number;
  status: 'active' | 'idle' | 'disconnected';
  startedAt: string;
  endedAt?: string;
}

const users    = new Map<string, User>();
const sessions = new Map<string, Session>();

// Synchronous seed — users available immediately, no race condition
const SALT = 10;
users.set('user-1', {
  id: 'user-1',
  username: 'admin',
  email: 'admin@remotelink.local',
  passwordHash: bcrypt.hashSync('admin123', SALT),
  role: 'admin',
  createdAt: new Date().toISOString(),
});
users.set('user-2', {
  id: 'user-2',
  username: 'demo',
  email: 'demo@remotelink.local',
  passwordHash: bcrypt.hashSync('demo123', SALT),
  role: 'user',
  createdAt: new Date().toISOString(),
});

export const findUserByUsername = (username: string): User | undefined =>
  [...users.values()].find(u => u.username === username);

export const findUserById = (id: string): User | undefined => users.get(id);

export const createSession = (userId: string, targetHost: string, port: number): Session => {
  const session: Session = {
    id: uuidv4(),
    userId,
    targetHost,
    port,
    status: 'active',
    startedAt: new Date().toISOString(),
  };
  sessions.set(session.id, session);
  return session;
};

export const findSessionById = (id: string): Session | undefined => sessions.get(id);

export const findSessionsByUser = (userId: string): Session[] =>
  [...sessions.values()].filter(s => s.userId === userId);

export const updateSessionStatus = (
  id: string,
  status: Session['status'],
  endedAt?: string
): Session | null => {
  const s = sessions.get(id);
  if (!s) return null;
  const updated: Session = { ...s, status, ...(endedAt ? { endedAt } : {}) };
  sessions.set(id, updated);
  return updated;
};
