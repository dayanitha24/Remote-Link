/**
 * routes/connect.ts
 * POST   /api/connect        → create session, log to S3
 * DELETE /api/connect/:id    → end session, log to S3
 */

import { Router, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { createSession, updateSessionStatus, findSessionById } from '../db/mockDb';
import { authMiddleware, AuthRequest } from '../middleware/auth';
import { logSessionEvent } from '../services/s3Logger';

const router = Router();
router.use(authMiddleware);

router.post('/', async (req: AuthRequest, res: Response): Promise<void> => {
  const { targetHost, port = 3389 } = req.body as { targetHost: string; port?: number };

  if (!targetHost) {
    res.status(400).json({ message: 'targetHost is required' });
    return;
  }

  const session   = createSession(req.userId!, targetHost, port);
  const signalKey = uuidv4();

  // Fire-and-forget S3 audit log
  logSessionEvent({
    event: 'session-start', sessionId: session.id,
    userId: req.userId!, targetHost, port,
    timestamp: session.startedAt,
  });

  res.status(201).json({ sessionId: session.id, signalKey, message: `Session created for ${targetHost}:${port}` });
});

router.delete('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const session = findSessionById(id);

  if (!session) { res.status(404).json({ message: 'Session not found' }); return; }
  if (session.userId !== req.userId) { res.status(403).json({ message: 'Forbidden' }); return; }

  const endedAt = new Date().toISOString();
  const updated = updateSessionStatus(id, 'disconnected', endedAt);

  logSessionEvent({
    event: 'session-end', sessionId: id,
    userId: req.userId!, targetHost: session.targetHost, port: session.port,
    timestamp: endedAt,
    durationMs: endedAt ? new Date(endedAt).getTime() - new Date(session.startedAt).getTime() : undefined,
  });

  res.json({ message: 'Session terminated', session: updated });
});

export default router;
