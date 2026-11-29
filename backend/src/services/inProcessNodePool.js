import os from 'node:os';
import path from 'node:path';
import { LocalStorageNodeHandler } from '../storageNode.js';

/**
 * In-process Storage Node Pool for serverless environments (e.g., Vercel)
 * where long-running TCP gRPC listeners cannot bind separate ports.
 */
export class InProcessNodePool {
  constructor(nodeIds = ['node-1', 'node-2', 'node-3']) {
    this.handlers = new Map();
    const baseDir = path.join(os.tmpdir(), 'doss-nodes');
    for (const id of nodeIds) {
      this.handlers.set(
        id,
        new LocalStorageNodeHandler(id, path.join(baseDir, id), 10 * 1024 * 1024 * 1024)
      );
    }
  }

  registerNode(node_id) {
    if (!this.handlers.has(node_id)) {
      const baseDir = path.join(os.tmpdir(), 'doss-nodes');
      this.handlers.set(
        node_id,
        new LocalStorageNodeHandler(node_id, path.join(baseDir, node_id), 10 * 1024 * 1024 * 1024)
      );
    }
  }

  async putChunk(nodeId, chunkId, data, sha256) {
    const h = this.handlers.get(nodeId);
    if (!h) throw new Error(`Unknown node_id: ${nodeId}`);
    const res = await h.putChunk({ chunk_id: chunkId, data, sha256 });
    if (!res.success) throw new Error(res.error);
  }

  async getChunk(nodeId, chunkId) {
    const h = this.handlers.get(nodeId);
    if (!h) throw new Error(`Unknown node_id: ${nodeId}`);
    const res = await h.getChunk({ chunk_id: chunkId });
    if (!res.found) throw new Error(res.error || 'Chunk not found');
    return { data: res.data, sha256: res.sha256 };
  }

  async deleteChunk(nodeId, chunkId) {
    const h = this.handlers.get(nodeId);
    if (!h) return;
    await h.deleteChunk({ chunk_id: chunkId });
  }

  async verifyChunk(nodeId, chunkId, expectedSha256) {
    const h = this.handlers.get(nodeId);
    if (!h) return { exists: false, valid: false, actual_sha256: 'UNREACHABLE' };
    return h.verifyChunk({ chunk_id: chunkId, expected_sha256: expectedSha256 });
  }

  async sweepHeartbeats(store) {
    const results = [];
    for (const [nodeId, h] of this.handlers.entries()) {
      const start = Date.now();
      const hb = await h.heartbeat();
      const info = {
        node_id: nodeId,
        grpc_addr: `inprocess://${nodeId}`,
        status: hb.status,
        used_bytes: hb.used_bytes,
        capacity_bytes: hb.capacity_bytes,
        chunk_count: hb.chunk_count,
        latency_ms: Date.now() - start,
        last_heartbeat: new Date().toISOString(),
      };
      await store.upsertNode(info);
      results.push(info);
    }
    return results;
  }
}
