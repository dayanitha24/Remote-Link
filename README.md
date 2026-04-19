# 🖥️ RemoteLink — Remote Access System

A full-stack **Remote Access System** built with React + TypeScript, Node.js + Express, WebRTC, and Docker.

---

## 📁 Project Structure

```
remote-access-system/
├── frontend/                  ← React + TypeScript + TailwindCSS
│   ├── src/
│   │   ├── api/
│   │   │   └── client.ts      ← All HTTP calls to backend (fetch)
│   │   ├── components/
│   │   │   ├── Login.tsx       ← Auth screen → POST /api/auth/login
│   │   │   ├── Dashboard.tsx   ← Session list → GET /api/session
│   │   │   └── Connect.tsx     ← WebRTC screen → POST /api/connect
│   │   ├── hooks/
│   │   │   ├── useAuth.ts      ← JWT token storage + user state
│   │   │   └── useWebRTC.ts    ← RTCPeerConnection + Socket.IO signaling
│   │   ├── types/
│   │   │   └── index.ts        ← Shared TypeScript interfaces
│   │   ├── App.tsx             ← Root component + view routing
│   │   ├── main.tsx            ← ReactDOM entry point
│   │   └── index.css           ← Tailwind + custom terminal styles
│   ├── Dockerfile
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   └── package.json
│
├── backend/                   ← Node.js + Express + Socket.IO
│   ├── src/
│   │   ├── db/
│   │   │   └── mockDb.ts      ← In-memory DB (mirrors PostgreSQL schema)
│   │   ├── middleware/
│   │   │   └── auth.ts        ← JWT verify middleware + signToken()
│   │   ├── routes/
│   │   │   ├── auth.ts        ← POST /api/auth/login, /logout, GET /me
│   │   │   ├── connect.ts     ← POST /api/connect, DELETE /api/connect/:id
│   │   │   └── session.ts     ← GET /api/session, GET /api/session/:id
│   │   ├── types/
│   │   │   └── index.ts       ← SignalMessage type
│   │   └── server.ts          ← Express app + Socket.IO signaling server
│   ├── Dockerfile
│   ├── tsconfig.json
│   └── package.json
│
├── docker-compose.yml         ← Run everything with one command
└── README.md
```

---

## 🔄 Data Flow

```
User types credentials
        │
        ▼
  Login.tsx (React)
        │  POST /api/auth/login
        ▼
  auth.ts (Express route)
        │  findUserByUsername() → bcrypt.compare()
        ▼
  mockDb.ts (in-memory / PostgreSQL in prod)
        │  signToken() → JWT
        ▼
  Frontend stores JWT in localStorage
        │
        ▼
  Dashboard.tsx → GET /api/session (Bearer token)
        │
        ▼
  Session list displayed

  ─────── On "New Session" ──────────────────────

  Connect.tsx → POST /api/connect
        │  returns { sessionId, signalKey }
        ▼
  useWebRTC.ts
        │  socket.emit('join-session', { sessionId })
        │  RTCPeerConnection created
        │  SDP offer created → socket.emit('signal', offer)
        ▼
  server.ts (Socket.IO)
        │  Relays offer to remote peer in same session room
        ▼
  Remote peer answers → ICE negotiation
        ▼
  RTCPeerConnection.connectionState === 'connected'
        ▼
  DataChannel open — P2P tunnel active ✓
```

---

## ☁️ AWS Architecture Mapping

| Component         | Local (Dev)           | AWS (Production)                        |
|-------------------|-----------------------|-----------------------------------------|
| Frontend          | Vite dev server       | S3 + CloudFront CDN                     |
| Backend           | Express localhost     | ECS Fargate behind ALB                  |
| Database          | mockDb.ts (memory)    | RDS PostgreSQL (Multi-AZ)               |
| Realtime/Signaling| Socket.IO on Express  | API Gateway WebSocket API               |
| Session storage   | In-memory JS array    | ElastiCache (Redis)                     |
| Auth              | JWT (local verify)    | Cognito User Pools or custom Authorizer |
| DNS               | localhost             | Route 53                                |
| Container registry| local docker          | Amazon ECR                              |

---

## 🚀 How to Run in VS Code

### Option A — Without Docker (Recommended for Development)

**Prerequisites:** Node.js 18+ installed

**Step 1 — Open project in VS Code**
```bash
code remote-access-system
```

**Step 2 — Install and run the Backend**

Open a terminal in VS Code (`Ctrl+`` ` ``):
```bash
cd backend
npm install
npm run dev
```
You should see:
```
╔══════════════════════════════════════╗
║   RemoteLink Backend — ONLINE        ║
║   REST  → http://localhost:5000      ║
╚══════════════════════════════════════╝
```

**Step 3 — Install and run the Frontend**

Open a **second terminal** in VS Code (`Ctrl+Shift+5` or click `+`):
```bash
cd frontend
npm install
npm run dev
```
You should see:
```
  ➜  Local:   http://localhost:3000/
```

**Step 4 — Open in browser**

Navigate to: **http://localhost:3000**

Login with demo credentials:
- Username: `admin`
- Password: `admin123`

---

### Option B — With Docker Compose

**Prerequisites:** Docker Desktop installed and running

```bash
# From the root of the project:
docker compose up --build
```

Then open: **http://localhost:3000**

---

## 🧪 API Testing (curl)

```bash
# Login
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}'

# Copy the token from response, then:

# Get sessions
curl http://localhost:5000/api/session \
  -H "Authorization: Bearer <YOUR_TOKEN>"

# Start a new connection
curl -X POST http://localhost:5000/api/connect \
  -H "Authorization: Bearer <YOUR_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"targetHost":"192.168.1.100","port":3389}'

# Health check
curl http://localhost:5000/health
```

---

## 💡 VS Code Tips

- Install the **ESLint** extension for inline TypeScript errors
- Install **Tailwind CSS IntelliSense** for class autocomplete
- Use **Thunder Client** extension instead of curl for API testing
- Split your terminal: one for backend, one for frontend
