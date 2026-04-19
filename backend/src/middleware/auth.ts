/**
 * middleware/auth.ts
 * JWT authentication middleware.
 * Verifies Bearer token on protected routes.
 *
 * AWS equivalent: API Gateway Authorizer Lambda, or Cognito JWT validation.
 */

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'ras-dev-secret-change-in-production';

// Extend Express Request to carry decoded user payload
export interface AuthRequest extends Request {
  userId?: string;
  userRole?: string;
}

export interface JwtPayload {
  userId: string;
  username: string;
  role: string;
}

export function authMiddleware(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;

  // Expect "Authorization: Bearer <token>"
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ message: 'Missing or invalid Authorization header' });
    return;
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload;
    req.userId = decoded.userId;
    req.userRole = decoded.role;
    next();
  } catch {
    res.status(401).json({ message: 'Token expired or invalid' });
  }
}

/** Helper to sign a JWT for a user */
export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '24h' });
}
