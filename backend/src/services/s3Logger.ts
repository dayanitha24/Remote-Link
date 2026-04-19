/**
 * s3Logger.ts — AWS S3 session event logger
 *
 * When AWS credentials are configured, session start/end events are
 * written to S3 as JSON audit logs. If S3 is not configured the app
 * works fully without it — logging is silently skipped.
 *
 * AWS stack used (from the PDF):
 *   S3  — object storage for session audit logs
 *   Lambda (future hook) — triggered on S3 PutObject for alerting
 *
 * Optional env vars:
 *   AWS_REGION=us-east-1
 *   AWS_S3_BUCKET=your-remotelink-logs
 *   AWS_ACCESS_KEY_ID=...      (or use attached IAM role)
 *   AWS_SECRET_ACCESS_KEY=...
 */

import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const BUCKET = process.env.AWS_S3_BUCKET;
const REGION = process.env.AWS_REGION || 'us-east-1';

const s3 = BUCKET ? new S3Client({ region: REGION }) : null;

export interface SessionLogEntry {
  event:      'session-start' | 'session-end';
  sessionId:  string;
  userId:     string;
  targetHost: string;
  port:       number;
  timestamp:  string;
  durationMs?: number;
}

/**
 * logSessionEvent — write a session audit record to S3.
 * Key: sessions/YYYY-MM-DD/<sessionId>/<event>.json
 * Non-blocking: errors are swallowed (app works without AWS).
 */
export async function logSessionEvent(entry: SessionLogEntry): Promise<void> {
  if (!s3 || !BUCKET) return;

  const date = entry.timestamp.slice(0, 10);
  const key  = `sessions/${date}/${entry.sessionId}/${entry.event}.json`;

  try {
    await s3.send(new PutObjectCommand({
      Bucket:      BUCKET,
      Key:         key,
      Body:        JSON.stringify(entry, null, 2),
      ContentType: 'application/json',
    }));
    console.log(`[S3] Logged ${entry.event} → s3://${BUCKET}/${key}`);
  } catch (err) {
    console.warn(`[S3] Log failed (${entry.event}):`, (err as Error).message);
  }
}
