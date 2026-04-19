/**
 * types/index.ts
 * Shared TypeScript types for the backend.
 */

export interface SignalMessage {
  type: 'offer' | 'answer' | 'ice-candidate' | 'hang-up';
  payload: RTCSessionDescriptionInit | RTCIceCandidateInit | null;
  sessionId: string;
}
