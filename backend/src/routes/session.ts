/**
 * routes/session.ts
 * GET /api/session     → list all sessions for current user
 * GET /api/session/:id → get a single session
 *
 * AWS equivalent: API Gateway → Lambda → RDS Proxy query.
 */

import { Router, Response } from 'express';
import { findSessionsByUser, findSessionById } from '../db/mockDb';
import { authMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();

// All session routes require authentication
router.use(authMiddleware);

// ─── GET /api/session ─────────────────────────────────────
router.get('/', (req: AuthRequest, res: Response) => {
  // Fetch all sessions owned by this user
  const sessions = findSessionsByUser(req.userId!);

  // Map to safe API shape (same field names as frontend type)
  res.json(
    sessions.map((s) => ({
      id: s.id,
      userId: s.userId,
      targetHost: s.targetHost,
      port: s.port,
      status: s.status,
      startedAt: s.startedAt,
      endedAt: s.endedAt,
    }))
  );
});

// ─── GET /api/session/:id ─────────────────────────────────
router.get('/:id', (req: AuthRequest, res: Response): void => {
  const session = findSessionById(req.params.id);

  if (!session) {
    res.status(404).json({ message: 'Session not found' });
    return;
  }

  // Ensure user can only see their own sessions
  if (session.userId !== req.userId && req.userRole !== 'admin') {
    res.status(403).json({ message: 'Forbidden' });
    return;
  }

  res.json(session);
});

export default router;
