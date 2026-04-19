/**
 * routes/auth.ts
 * POST /api/auth/login  → validate credentials, return JWT
 * POST /api/auth/logout → (stateless JWT: client just drops token)
 * GET  /api/auth/me     → return current user from token
 *
 * AWS equivalent: Cognito User Pools / custom Lambda authorizer.
 */

import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { findUserByUsername, findUserById } from '../db/mockDb';
import { signToken, authMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();

// ─── POST /api/auth/login ─────────────────────────────────
router.post('/login', async (req: Request, res: Response): Promise<void> => {
  const { username, password } = req.body as { username: string; password: string };

  // Basic input validation
  if (!username || !password) {
    res.status(400).json({ message: 'Username and password are required' });
    return;
  }

  // Look up user
  const user = findUserByUsername(username);
  if (!user) {
    // Use same message for wrong user/pass (avoids user enumeration)
    res.status(401).json({ message: 'Invalid credentials' });
    return;
  }

  // Compare bcrypt hash
  const passwordMatch = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatch) {
    res.status(401).json({ message: 'Invalid credentials' });
    return;
  }

  // Sign JWT
  const token = signToken({
    userId: user.id,
    username: user.username,
    role: user.role,
  });

  // Return token + safe user object (no passwordHash!)
  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    },
  });
});

// ─── POST /api/auth/logout ────────────────────────────────
// JWT is stateless — logout is handled client-side by deleting the token.
// In production, you'd maintain a token denylist in Redis/ElastiCache.
router.post('/logout', (_req: Request, res: Response) => {
  res.json({ message: 'Logged out successfully' });
});

// ─── GET /api/auth/me ─────────────────────────────────────
router.get('/me', authMiddleware, (req: AuthRequest, res: Response): void => {
  const user = findUserById(req.userId!);
  if (!user) {
    res.status(404).json({ message: 'User not found' });
    return;
  }

  res.json({
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  });
});

// ─── POST /api/auth/refresh ──────────────────────────────
// Exchange a still-valid token for a fresh one (sliding session).
// Client should call this proactively (e.g. every 20min) or on 401.
router.post('/refresh', authMiddleware, (req: AuthRequest, res: Response): void => {
  const user = findUserById(req.userId!);
  if (!user) {
    res.status(404).json({ message: 'User not found' });
    return;
  }
  const token = signToken({ userId: user.id, username: user.username, role: user.role });
  res.json({ token });
});

export default router;
