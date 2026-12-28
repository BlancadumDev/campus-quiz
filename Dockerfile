# Etapa 1: compilar el frontend React (Vite)
FROM node:22-alpine AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# Etapa 2: servidor de producción Node.js (API + Socket.IO + estáticos)
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3001 \
    DATA_FILE=/data/db.json

COPY server/package*.json ./server/
RUN npm --prefix server ci --omit=dev

COPY server/src ./server/src
COPY --from=client-builder /app/client/dist ./client/dist

RUN mkdir -p /data

EXPOSE 3001

CMD ["node", "server/src/index.js"]
