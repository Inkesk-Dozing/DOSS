import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import { ChunkBlobModel } from '../models/mongooseModels.js';
import { sha256Hex } from './chunker.js';
import { LocalStorageNodeHandler } from '../storageNode.js';

/**
 * In-process Storage Node Pool for serverless environments (e.g., Vercel).
 * When MongoDB is connected (readyState === 1), chunk payloads are persisted
 * in MongoDB (`chunkblobs` collection) so uploads, downloads, and integrity
 * checks survive across cold starts and page reloads.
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

  useMongo() {
    return mongoose.connection.readyState === 1;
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

    if (this.useMongo()) {
      const actualSha = sha256Hex(data);
      if (sha256 && sha256 !== actualSha) {
        throw new Error('Checksum mismatch on chunk arrival');
      }
      await ChunkBlobModel.updateOne(
        { _id: `${nodeId}:${chunkId}` },
        {
          $set: {
            node_id: nodeId,
            chunk_id: chunkId,
            data,
            sha256: actualSha,
            size_bytes: data.length,
          },
        },
        { upsert: true }
      );
      return;
    }

    const res = await h.putChunk({ chunk_id: chunkId, data, sha256 });
    if (!res.success) throw new Error(res.error);
  }

  async getChunk(nodeId, chunkId) {
    const h = this.handlers.get(nodeId);
    if (!h) throw new Error(`Unknown node_id: ${nodeId}`);

    if (this.useMongo()) {
      const doc = await ChunkBlobModel.findById(`${nodeId}:${chunkId}`).lean();
      if (!doc) throw new Error('Chunk not found');
      const buf = Buffer.isBuffer(doc.data) ? doc.data : Buffer.from(doc.data.buffer || doc.data);
      return { data: buf, sha256: doc.sha256 };
    }

    const res = await h.getChunk({ chunk_id: chunkId });
    if (!res.found) throw new Error(res.error || 'Chunk not found');
    return { data: res.data, sha256: res.sha256 };
  }

  async deleteChunk(nodeId, chunkId) {
    const h = this.handlers.get(nodeId);
    if (!h) return;
    if (this.useMongo()) {
      await ChunkBlobModel.deleteOne({ _id: `${nodeId}:${chunkId}` });
      return;
    }
    await h.deleteChunk({ chunk_id: chunkId });
  }

  async verifyChunk(nodeId, chunkId, expectedSha256) {
    const h = this.handlers.get(nodeId);
    if (!h) return { exists: false, valid: false, actual_sha256: 'UNREACHABLE' };

    if (this.useMongo()) {
      const doc = await ChunkBlobModel.findById(`${nodeId}:${chunkId}`).lean();
      if (!doc) return { exists: false, valid: false, actual_sha256: '' };
      const buf = Buffer.isBuffer(doc.data) ? doc.data : Buffer.from(doc.data.buffer || doc.data);
      const actual = sha256Hex(buf);
      const valid = !expectedSha256 || actual === expectedSha256;
      return { exists: true, valid, actual_sha256: actual };
    }

    return h.verifyChunk({ chunk_id: chunkId, expected_sha256: expectedSha256 });
  }

  async sweepHeartbeats(store) {
    const results = [];
    for (const [nodeId, h] of this.handlers.entries()) {
      const start = Date.now();
      let chunkCount = 0;
      let usedBytes = 0;

      if (this.useMongo()) {
        const [agg] = await ChunkBlobModel.aggregate([
          { $match: { node_id: nodeId } },
          {
            $group: {
              _id: null,
              chunk_count: { $sum: 1 },
              used_bytes: { $sum: '$size_bytes' },
            },
          },
        ]);
        chunkCount = Number(agg?.chunk_count || 0);
        usedBytes = Number(agg?.used_bytes || 0);
      } else {
        const hb = await h.heartbeat();
        chunkCount = hb.chunk_count;
        usedBytes = hb.used_bytes;
      }

      const info = {
        node_id: nodeId,
        grpc_addr: `inprocess://${nodeId}`,
        status: 'HEALTHY',
        used_bytes: usedBytes,
        capacity_bytes: 10 * 1024 * 1024 * 1024,
        chunk_count: chunkCount,
        latency_ms: Date.now() - start,
        last_heartbeat: new Date().toISOString(),
      };
      await store.upsertNode(info);
      results.push(info);
    }
    return results;
  }
}
