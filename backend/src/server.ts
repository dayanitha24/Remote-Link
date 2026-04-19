import express from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import authRoutes    from './routes/auth';
import connectRoutes from './routes/connect';
import sessionRoutes from './routes/session';
import type { SignalMessage } from './types';

const app        = express();
const httpServer = createServer(app);
const io         = new SocketIOServer(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
});

// socket.id → role
const roles = new Map<string, string>();

io.on('connection', (socket) => {
  console.log(`[+] ${socket.id}`);

  socket.on('join-session', ({ sessionId, role }: { sessionId: string; role: string }) => {
    socket.join(sessionId);
    roles.set(socket.id, role);
    console.log(`[join] ${socket.id} → ${sessionId} as ${role}`);
    socket.to(sessionId).emit('peer-joined', { peerId: socket.id, peerRole: role });
  });

  socket.on('viewer-ready', ({ sessionId }: { sessionId: string }) => {
    socket.to(sessionId).emit('viewer-ready');
  });

  // WebRTC signaling relay
  socket.on('signal', (msg: SignalMessage & { senderRole?: string; captureW?: number; captureH?: number }) => {
    console.log(`[sig] ${msg.type} → ${msg.sessionId}`);
    socket.to(msg.sessionId).emit('signal', msg);
  });

  // Native agent command relay:
  // Browser viewer forwards host commands here → agent receives them
  socket.on('agent-cmd', ({ sessionId, cmd, cw, ch }: { sessionId: string; cmd: object; cw: number; ch: number }) => {
    // Forward to the agent in the same session room
    socket.to(sessionId).emit('agent-cmd', { cmd, cw, ch });
  });

  socket.on('disconnect', () => {
    console.log(`[-] ${socket.id}`);
    roles.delete(socket.id);
    socket.rooms.forEach(room => socket.to(room).emit('peer-left', { peerId: socket.id }));
  });
});

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:3000' }));
app.use(express.json());
app.use('/api/auth',    authRoutes);
app.use('/api/connect', connectRoutes);
app.use('/api/session', sessionRoutes);
app.get('/health', (_req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 5000;
httpServer.listen(PORT, () => console.log(`RemoteLink backend on :${PORT}`));
export default app;
