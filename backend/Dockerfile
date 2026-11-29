FROM node:22-alpine AS control-plane
WORKDIR /app/backend
COPY proto /app/proto
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/src ./src
EXPOSE 8080
CMD ["node", "src/server.js"]

FROM node:22-alpine AS storage-node
WORKDIR /app/backend
COPY proto /app/proto
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/src ./src
EXPOSE 50051
CMD ["node", "src/storageNode.js"]
