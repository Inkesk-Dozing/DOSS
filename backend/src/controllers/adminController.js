import { v4 as uuidv4 } from 'uuid';
import { clusterEvents } from '../events/clusterEvents.js';

export function createAdminController(store, nodePool) {
  const logAction = async (actorId, actorEmail, action, resource, details) => {
    const entry = {
      id: uuidv4(),
      actor_id: actorId,
      actor_email: actorEmail,
      action,
      resource,
      details,
      created_at: new Date().toISOString(),
    };
    await store.appendAuditLog(entry);
    clusterEvents.emit('audit:new', entry);
  };

  return {
    async listNodes(_req, res) {
      const nodes = await store.listNodes();
      res.json({ success: true, message: 'Storage nodes retrieved', data: nodes });
    },

    async registerNode(req, res) {
      const { node_id, grpc_addr } = req.body ?? {};
      if (!node_id || !grpc_addr) {
        res.status(400).json({ success: false, message: 'node_id and grpc_addr required' });
        return;
      }
      nodePool.registerNode(String(node_id), String(grpc_addr));
      const nodes = await nodePool.sweepHeartbeats(store);
      clusterEvents.emit('node:health', nodes);
      await logAction(
        req.user.id,
        req.user.email,
        'NODE_REGISTER',
        String(node_id),
        `Registered node at ${grpc_addr}`
      );
      res.json({ success: true, message: 'Node registered and probed', data: nodes });
    },

    async triggerHealthCheck(_req, res) {
      const nodes = await nodePool.sweepHeartbeats(store);
      clusterEvents.emit('node:health', nodes);
      res.json({ success: true, message: 'Cluster health check completed', data: nodes });
    },

    async listUsers(_req, res) {
      const users = await store.listUsers();
      res.json({ success: true, message: 'Users listed', data: users });
    },

    async updateQuota(req, res) {
      const quotaBytes = Number(req.body?.quota_bytes);
      if (!Number.isFinite(quotaBytes) || quotaBytes < 1024 * 1024) {
        res
          .status(400)
          .json({ success: false, message: 'Minimum quota is 1 MiB (1048576 bytes)' });
        return;
      }
      try {
        await store.updateUserQuota(String(req.params.userId), quotaBytes);
        await logAction(
          req.user.id,
          req.user.email,
          'QUOTA_UPDATE',
          String(req.params.userId),
          `Updated quota to ${quotaBytes} bytes`
        );
        res.json({ success: true, message: 'User quota updated' });
      } catch (err) {
        res.status(404).json({ success: false, message: err?.message || 'User not found' });
      }
    },

    async listAuditLogs(req, res) {
      const rawLimit = Number(req.query?.limit ?? 100);
      const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.floor(rawLimit), 1), 500) : 100;
      const actionFilter = typeof req.query?.action === 'string' ? req.query.action.trim().toUpperCase() : '';
      let logs = await store.listAuditLogs(limit);
      if (actionFilter) {
        logs = logs.filter((entry) => String(entry.action).toUpperCase() === actionFilter);
      }
      res.json({ success: true, message: 'Audit logs retrieved', data: logs });
    },

    async getClusterStats(_req, res) {
      const [users, nodes, tree] = await Promise.all([
        store.listUsers(),
        store.listNodes(),
        store.getAdminStorageTree(),
      ]);
      const totalUsedBytes = users.reduce((acc, u) => acc + (u.used_bytes || 0), 0);
      const totalQuotaBytes = users.reduce((acc, u) => acc + (u.quota_bytes || 0), 0);
      const totalBuckets = tree.reduce((acc, u) => acc + (u.buckets?.length || 0), 0);
      const totalObjects = tree.reduce(
        (acc, u) => acc + (u.buckets || []).reduce((bAcc, b) => bAcc + (b.objects?.length || 0), 0),
        0
      );
      res.json({
        success: true,
        message: 'Cluster stats retrieved',
        data: {
          users_count: users.length,
          buckets_count: totalBuckets,
          objects_count: totalObjects,
          nodes_total: nodes.length,
          nodes_healthy: nodes.filter((n) => n.status === 'HEALTHY').length,
          used_bytes: totalUsedBytes,
          quota_bytes: totalQuotaBytes,
        },
      });
    },

    async getStorageTree(_req, res) {
      const tree = await store.getAdminStorageTree();
      res.json({ success: true, message: 'Tenant storage tree retrieved', data: tree });
    },
  };
}
