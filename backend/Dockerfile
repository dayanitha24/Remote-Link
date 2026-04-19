# ─── Stage 1: Build ───────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install

COPY . .
RUN npm run build
# Output TypeScript compiled to /app/dist

# ─── Stage 2: Production runtime ──────────────────────────
FROM node:20-alpine

WORKDIR /app

# Only install production dependencies
COPY package.json package-lock.json* ./
RUN npm install --omit=dev

# Copy compiled JS from builder
COPY --from=builder /app/dist ./dist

# Environment variables (override via ECS task definition / .env)
ENV PORT=5000
ENV NODE_ENV=production
ENV JWT_SECRET=change-this-in-production

EXPOSE 5000

# Health check for ECS/ALB target group
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://localhost:5000/health || exit 1

CMD ["node", "dist/server.js"]

# AWS equivalent:
#  1. docker build + push to ECR
#  2. ECS Fargate task definition points to ECR image
#  3. ALB routes /api/* → this container (port 5000)
#  4. RDS PostgreSQL replaces mockDb.ts
