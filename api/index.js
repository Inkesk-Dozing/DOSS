import { randomUUID } from 'node:crypto';
import { createApp } from '../backend/src/app.js';
import { hashPassword } from '../backend/src/middleware/auth.js';
import { InProcessNodePool } from '../backend/src/services/inProcessNodePool.js';
import { InMemoryMetadataStore, MongoMetadataStore } from '../backend/src/store/index.js';

let cachedApp = null;

async function seedDefaults(store) {
  const accounts = [
    ['admin@vaultmesh.io', 'Cluster Administrator', 'Admin@123', 'admin', 10 * 1024 * 1024 * 1024],
    ['user@vaultmesh.io', 'Demo Cloud User', 'User@123', 'user', 1024 * 1024 * 1024],
  ];
  for (const [email, fullName, password, role, quota] of accounts) {
    const existing = await store.findUserByEmail(email);
    if (!existing) {
      const userId = randomUUID();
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
          id: randomUUID(),
          owner_id: userId,
          name: 'default-drive',
          visibility: 'private',
          created_at: new Date().toISOString(),
        })
        .catch(() => {});
    }
  }
}

async function getApp() {
  if (cachedApp) return cachedApp;

  const mongoUri = process.env.MONGODB_URI;
  const store =
    mongoUri && process.env.STORE_MODE !== 'memory'
      ? await MongoMetadataStore.connect(mongoUri)
      : new InMemoryMetadataStore();

  await seedDefaults(store);

  const nodePool = new InProcessNodePool(['node-1', 'node-2', 'node-3']);
  await nodePool.sweepHeartbeats(store);

  cachedApp = createApp({
    store,
    nodePool,
    jwtSecret:
      process.env.JWT_SECRET || 'vaultmesh-super-secret-jwt-key-change-in-production',
    chunkSizeBytes: Number(process.env.CHUNK_SIZE_BYTES || 262_144),
    replicationFactor: Number(process.env.REPLICATION_FACTOR || 2),
  });

  return cachedApp;
}

export default async function handler(req, res) {
  const app = await getApp();
  return app(req, res);
}
