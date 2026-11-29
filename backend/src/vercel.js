import express from 'express';
import { createApp } from './app.js';
import { hashPassword } from './middleware/auth.js';
import { InProcessNodePool } from './services/inProcessNodePool.js';
import { InMemoryMetadataStore, MongoMetadataStore } from './store/index.js';

let cachedExpressApp = null;

async function seedDefaults(store) {
  const accounts = [
    [
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000011',
      'admin@doss.io',
      'Cluster Administrator',
      'Admin@123',
      'admin',
      10 * 1024 * 1024 * 1024,
    ],
    [
      '00000000-0000-4000-8000-000000000002',
      '00000000-0000-4000-8000-000000000012',
      'user@doss.io',
      'Demo Cloud User',
      'User@123',
      'user',
      1024 * 1024 * 1024,
    ],
  ];
  for (const [userId, bucketId, email, fullName, password, role, quota] of accounts) {
    const existing = await store.findUserByEmail(email);
    if (!existing) {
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
          id: bucketId,
          owner_id: userId,
          name: 'default-drive',
          visibility: 'private',
          created_at: new Date().toISOString(),
        })
        .catch(() => {});
    }
  }
}

async function initApp() {
  if (cachedExpressApp) return cachedExpressApp;

  const mongoUri = process.env.MONGODB_URI;
  const store =
    mongoUri && process.env.STORE_MODE !== 'memory'
      ? await MongoMetadataStore.connect(mongoUri)
      : new InMemoryMetadataStore();

  await seedDefaults(store);

  const nodePool = new InProcessNodePool(['node-1', 'node-2', 'node-3']);
  await nodePool.sweepHeartbeats(store);

  cachedExpressApp = createApp({
    store,
    nodePool,
    jwtSecret: process.env.JWT_SECRET || 'doss-super-secret-jwt-key-change-in-production',
    chunkSizeBytes: Number(process.env.CHUNK_SIZE_BYTES || 262_144),
    replicationFactor: Number(process.env.REPLICATION_FACTOR || 2),
  });

  return cachedExpressApp;
}

const wrapper = express();
wrapper.use(async (req, res, next) => {
  try {
    const app = await initApp();
    return app(req, res, next);
  } catch (err) {
    return next(err);
  }
});

export default wrapper;
