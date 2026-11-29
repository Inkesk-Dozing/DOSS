import * as grpc from '@grpc/grpc-js';
import { loadStorageProto } from './protoLoader.js';

function normalizeGrpcTarget(addr) {
  return addr.replace(/^https?:\/\//i, '').trim();
}

export class NodePool {
  constructor(initial = []) {
    this.nodes = new Map();
    this.pkg = loadStorageProto();
    for (const n of initial) {
      this.nodes.set(n.node_id, n);
    }
  }

  registerNode(node_id, grpc_addr) {
    this.nodes.set(node_id, { node_id, grpc_addr });
  }

  listEndpoints() {
    return Array.from(this.nodes.values()).sort((a, b) => a.node_id.localeCompare(b.node_id));
  }

  getClient(nodeId) {
    const ep = this.nodes.get(nodeId);
    if (!ep) throw new Error(`Unknown node_id: ${nodeId}`);
    return new this.pkg.StorageNode(
      normalizeGrpcTarget(ep.grpc_addr),
      grpc.credentials.createInsecure()
    );
  }

  callUnary(client, method, req, timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      const deadline = new Date(Date.now() + timeoutMs);
      client[method](req, { deadline }, (err, res) => {
        if (err) return reject(err);
        resolve(res);
      });
    });
  }

  async putChunk(nodeId, chunkId, data, sha256) {
    const client = this.getClient(nodeId);
    try {
      const res = await this.callUnary(client, 'PutChunk', {
        chunk_id: chunkId,
        data,
        sha256,
      });
      if (!res.success) {
        throw new Error(`Node ${nodeId} rejected chunk: ${res.error}`);
      }
    } finally {
      client.close();
    }
  }

  async getChunk(nodeId, chunkId) {
    const client = this.getClient(nodeId);
    try {
      const res = await this.callUnary(client, 'GetChunk', { chunk_id: chunkId });
      if (!res.found) {
        throw new Error(`Chunk ${chunkId} not found on ${nodeId}: ${res.error}`);
      }
      const buf = Buffer.isBuffer(res.data) ? res.data : Buffer.from(res.data || []);
      return { data: buf, sha256: res.sha256 };
    } finally {
      client.close();
    }
  }

  async deleteChunk(nodeId, chunkId) {
    const client = this.getClient(nodeId);
    try {
      const res = await this.callUnary(client, 'DeleteChunk', { chunk_id: chunkId });
      if (!res.success) throw new Error(res.error);
    } finally {
      client.close();
    }
  }

  async verifyChunk(nodeId, chunkId, expectedSha256) {
    const client = this.getClient(nodeId);
    try {
      return await this.callUnary(client, 'VerifyChunk', {
        chunk_id: chunkId,
        expected_sha256: expectedSha256,
      });
    } finally {
      client.close();
    }
  }

  async sweepHeartbeats(store) {
    const endpoints = this.listEndpoints();
    const results = [];

    for (const ep of endpoints) {
      const start = Date.now();
      let info;
      const client = this.getClient(ep.node_id);

      try {
        const hb = await this.callUnary(
          client,
          'Heartbeat',
          { requester: 'control-plane' },
          3000
        );
        info = {
          node_id: ep.node_id,
          grpc_addr: ep.grpc_addr,
          status: hb.status === 'HEALTHY' ? 'HEALTHY' : 'DEGRADED',
          used_bytes: Number(hb.used_bytes || 0),
          capacity_bytes: Number(hb.capacity_bytes || 0),
          chunk_count: Number(hb.chunk_count || 0),
          latency_ms: Date.now() - start,
          last_heartbeat: new Date().toISOString(),
        };
      } catch {
        info = {
          node_id: ep.node_id,
          grpc_addr: ep.grpc_addr,
          status: 'OFFLINE',
          used_bytes: 0,
          capacity_bytes: 0,
          chunk_count: 0,
          latency_ms: -1,
          last_heartbeat: new Date().toISOString(),
        };
      } finally {
        client.close();
      }

      await store.upsertNode(info);
      results.push(info);
    }

    return results;
  }
}
