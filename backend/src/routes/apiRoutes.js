import express, { Router } from 'express';
import multer from 'multer';
import { createAdminController } from '../controllers/adminController.js';
import { createAuthController } from '../controllers/authController.js';
import { createStorageController } from '../controllers/storageController.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';

const upload = multer({ storage: multer.memoryStorage() });

export function buildApiRouter(deps) {
  const router = Router();
  let totalHttpRequests = 0;
  router.use((_req, _res, next) => {
    totalHttpRequests += 1;
    next();
  });
  const authLimiter = createRateLimiter({ windowMs: 60_000, max: 120 });
  const auth = authenticate(deps.jwtSecret);

  const authCtrl = createAuthController(deps.store, deps.jwtSecret);
  const storageCtrl = createStorageController({
    store: deps.store,
    nodePool: deps.nodePool,
    chunkSizeBytes: deps.chunkSizeBytes,
    replicationFactor: deps.replicationFactor,
    jwtSecret: deps.jwtSecret,
  });
  const adminCtrl = createAdminController(deps.store, deps.nodePool);

  // Health & Public
  router.get('/health', async (req, res) => {
    if (req.query.verbose === '1') {
      const nodes = await deps.store.listNodes();
      const healthyNodes = nodes.filter((n) => n.status === 'HEALTHY').length;
      res.json({
        success: true,
        service: 'DOSS-express-control-plane',
        status: 'ok',
        uptime_seconds: Math.floor(process.uptime()),
        nodes_total: nodes.length,
        nodes_healthy: healthyNodes,
      });
      return;
    }
    res.json({ success: true, service: 'DOSS-express-control-plane', status: 'ok' });
  });
  router.get('/metrics', async (_req, res) => {
    const nodes = await deps.store.listNodes();
    const healthy = nodes.filter((n) => n.status === 'HEALTHY').length;
    const lines = [
      '# HELP doss_http_requests_total Total API requests handled',
      '# TYPE doss_http_requests_total counter',
      `doss_http_requests_total ${totalHttpRequests}`,
      '# HELP doss_storage_nodes_total Total registered storage nodes',
      '# TYPE doss_storage_nodes_total gauge',
      `doss_storage_nodes_total ${nodes.length}`,
      '# HELP doss_storage_nodes_healthy Healthy storage nodes',
      '# TYPE doss_storage_nodes_healthy gauge',
      `doss_storage_nodes_healthy ${healthy}`,
    ];
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.send(lines.join('\n') + '\n');
  });
  router.get('/public/objects/:objectId', storageCtrl.downloadPublicObject);
  router.get('/public/objects/:objectId/view', storageCtrl.viewPublicObject);
  router.head('/public/objects/:objectId', storageCtrl.headPublicObject);
  router.get('/presigned/:objectId', storageCtrl.downloadPresignedObject);
  router.put('/presigned/upload', express.raw({ type: '*/*', limit: '20mb' }), storageCtrl.uploadPresignedObject);

  // Auth (Access + Refresh Tokens)
  router.post('/auth/register', authLimiter, authCtrl.register);
  router.post('/auth/login', authLimiter, authCtrl.login);
  router.post('/auth/refresh', authCtrl.refresh);
  router.post('/auth/logout', auth, authCtrl.logout);

  // User Profile & Usage Dashboard
  router.get('/users/me', auth, authCtrl.getMe);
  router.get('/dashboard/usage', auth, storageCtrl.getUsageDashboard);

  // Buckets & Objects
  router.get('/buckets', auth, storageCtrl.listBuckets);
  router.post('/buckets', auth, storageCtrl.createBucket);
  router.patch('/buckets/:bucketId', auth, storageCtrl.updateBucket);
  router.delete('/buckets/:bucketId', auth, storageCtrl.deleteBucket);
  router.get('/buckets/:bucketId/objects', auth, storageCtrl.listObjects);
  router.post('/buckets/:bucketId/objects', auth, upload.single('file'), storageCtrl.uploadObject);
  router.post('/buckets/:bucketId/presign-upload', auth, storageCtrl.createPresignedUploadUrl);
  router.post('/buckets/:bucketId/uploads/init', auth, storageCtrl.initChunkedUpload);
  router.post(
    '/uploads/:uploadId/chunk/:index',
    auth,
    express.raw({ type: 'application/octet-stream', limit: '4mb' }),
    storageCtrl.uploadChunkPart
  );
  router.get('/uploads/:uploadId', auth, storageCtrl.getChunkedUploadStatus);
  router.post('/uploads/:uploadId/complete', auth, storageCtrl.completeChunkedUpload);
  router.delete('/uploads/:uploadId', auth, storageCtrl.abortChunkedUpload);
  router.head('/objects/:objectId', auth, storageCtrl.headObject);
  router.post('/objects/:objectId/presign', auth, storageCtrl.createPresignedUrl);
  router.get('/objects/:objectId/download', auth, storageCtrl.downloadObject);
  router.post('/objects/:objectId/verify', auth, storageCtrl.verifyObject);
  router.patch('/objects/:objectId/metadata', auth, storageCtrl.updateObjectMetadata);
  router.patch('/objects/:objectId/visibility', auth, storageCtrl.updateObjectVisibility);
  router.patch('/objects/:objectId/viewable', auth, storageCtrl.updateObjectViewable);
  router.post('/objects/:objectId/copy', auth, storageCtrl.copyObject);
  router.delete('/objects/:objectId', auth, storageCtrl.deleteObject);

  // Admin & Cluster Health (RBAC: admin)
  router.get('/admin/nodes', auth, adminCtrl.listNodes);
  router.post('/admin/nodes', auth, requireAdmin, adminCtrl.registerNode);
  router.post('/admin/nodes/health-check', auth, requireAdmin, adminCtrl.triggerHealthCheck);
  router.get('/admin/users', auth, requireAdmin, adminCtrl.listUsers);
  router.patch('/admin/users/:userId/quota', auth, requireAdmin, adminCtrl.updateQuota);
  router.get('/admin/audit-logs', auth, requireAdmin, adminCtrl.listAuditLogs);
  router.get('/admin/stats', auth, requireAdmin, adminCtrl.getClusterStats);
  router.get('/admin/storage-tree', auth, requireAdmin, adminCtrl.getStorageTree);

  return router;
}
