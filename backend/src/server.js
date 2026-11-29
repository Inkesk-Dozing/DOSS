import 'dotenv/config';
import http from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import { createApp } from './app.js';
import { clusterEvents } from './events/clusterEvents.js';
import { hashPassword } from './middleware/auth.js';
import { NodePool } from './services/nodePool.js';
import { InMemoryMetadataStore, MongoMetadataStore } from './store/index.js';

function parseStorageNodes(raw) {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((entry) => {
      const idx = entry.indexOf('=');
      if (idx === -1) return null;
      return {
        node_id: entry.slice(0, idx).trim(),
        grpc_addr: entry.slice(idx + 1).trim(),
      };
    })
    .filter((x) => x !== null);
}

async function seedDefaultAccounts(store) {
  const accounts = [
    ['admin@vaultmesh.io', 'Cluster Administrator', 'Admin@123', 'admin', 10 * 1024 * 1024 * 1024],
    ['user@vaultmesh.io', 'Demo Cloud User', 'User@123', 'user', 1024 * 1024 * 1024],
  ];

  for (const [email, fullName, password, role, quota] of accounts) {
    const existing = await store.findUserByEmail(email);
    if (!existing) {
      const userId = uuidv4();
      await store.createUser({
        id: userId,
        email,
        full_name: fullName,
        password_hash: await hashPassword(password),
        role,
        quota_bytes: quota,
        created_at: new Date().toISOString(),
      });
      await store
        .createBucket({
          id: uuidv4(),
          owner_id: userId,
          name: 'default-drive',
          visibility: 'private',
          created_at: new Date().toISOString(),
        })
        .catch(() => {});
      console.log(`[VaultMesh] Seeded default account: ${email}`);
    }
  }
}

async function main() {
  const storeMode = (process.env.STORE_MODE || 'memory').toLowerCase();
  let store;

  if (storeMode === 'mongodb' || storeMode === 'mongo') {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/vaultmesh';
    console.log('[VaultMesh] Connecting to MongoDB (Mongoose ODM)...');
    store = await MongoMetadataStore.connect(mongoUri);
  } else {
    console.log('[VaultMesh] Running with in-memory metadata store (STORE_MODE=memory)');
    store = new InMemoryMetadataStore();
  }

  await seedDefaultAccounts(store);

  const nodesRaw =
    process.env.STORAGE_NODES ||
    'node-1=127.0.0.1:50051,node-2=127.0.0.1:50052,node-3=127.0.0.1:50053';
  const nodePool = new NodePool(parseStorageNodes(nodesRaw));

  const app = createApp({
    store,
    nodePool,
    jwtSecret:
      process.env.JWT_SECRET || 'vaultmesh-super-secret-jwt-key-change-in-production',
    chunkSizeBytes: Number(process.env.CHUNK_SIZE_BYTES || 262_144),
    replicationFactor: Number(process.env.REPLICATION_FACTOR || 2),
  });

  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: { origin: '*' },
  });

  io.on('connection', (socket) => {
    console.log(`[Socket.IO] Client connected: ${socket.id}`);
    store.listNodes().then((nodes) => socket.emit('node:health', nodes)).catch(() => {});
  });

  clusterEvents.on('node:health', (nodes) => io.emit('node:health', nodes));
  clusterEvents.on('object:uploaded', (obj) => io.emit('object:uploaded', obj));
  clusterEvents.on('object:deleted', (info) => io.emit('object:deleted', info));
  clusterEvents.on('audit:new', (entry) => io.emit('audit:new', entry));

  const initialNodes = await nodePool.sweepHeartbeats(store);
  clusterEvents.emit('node:health', initialNodes);

  setInterval(() => {
    nodePool
      .sweepHeartbeats(store)
      .then((nodes) => clusterEvents.emit('node:health', nodes))
      .catch(() => {});
  }, 15_000);

  const host = process.env.CONTROL_PLANE_HOST;
  const port = Number(process.env.CONTROL_PLANE_PORT || 8080);

  const onListen = () => {
    console.log(
      `[VaultMesh Control Plane] Express + Socket.IO listening on http://${host || 'localhost'}:${port}`
    );
  };

  if (host && host !== '0.0.0.0') {
    httpServer.listen(port, host, onListen);
  } else {
    httpServer.listen(port, onListen);
  }
}

main().catch((err) => {
  console.error('Fatal error starting VaultMesh Control Plane:', err);
  process.exit(1);
});
