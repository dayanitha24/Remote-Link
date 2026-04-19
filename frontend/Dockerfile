# ─── Stage 1: Build ───────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# Copy dependency files first (layer cache optimization)
COPY package.json package-lock.json* ./
RUN npm install

# Copy source and build
COPY . .
RUN npm run build
# Output is in /app/dist

# ─── Stage 2: Serve with Nginx ────────────────────────────
FROM nginx:alpine

# Copy built React app to Nginx's web root
COPY --from=builder /app/dist /usr/share/nginx/html

# Nginx config: route all requests to index.html (SPA routing)
RUN printf 'server {\n\
  listen 80;\n\
  root /usr/share/nginx/html;\n\
  index index.html;\n\
  location / {\n\
    try_files $uri $uri/ /index.html;\n\
  }\n\
  # Proxy API calls to backend\n\
  location /api {\n\
    proxy_pass http://backend:5000;\n\
    proxy_set_header Host $host;\n\
  }\n\
  location /socket.io {\n\
    proxy_pass http://backend:5000;\n\
    proxy_http_version 1.1;\n\
    proxy_set_header Upgrade $http_upgrade;\n\
    proxy_set_header Connection "Upgrade";\n\
  }\n\
}\n' > /etc/nginx/conf.d/default.conf

EXPOSE 80

# AWS equivalent: push this image to ECR → deploy via ECS Fargate
# or serve static dist from S3 behind CloudFront (better for prod)
